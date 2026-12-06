import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { config } from './server/config.ts';
import { initSchema, seedDefaultContent } from './server/db.ts';
import { timingSafeEqualStr } from './server/middleware.ts';
import { createApiRouter } from './server/routes.ts';

async function startServer() {
  await initSchema();
  await seedDefaultContent(false);

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers (frameguard disabled so preview iframe works cleanly)
  app.use(
    helmet({
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: config.isProd
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
              imgSrc: ["'self'", 'data:', 'blob:'],
              connectSrc: ["'self'"],
              frameAncestors: ['*'],
              objectSrc: ["'none'"],
              baseUri: ["'self'"],
            },
          }
        : false,
    })
  );

  // Strict CORS whitelist (never wildcard with credentials)
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const allowed = new Set<string>(config.corsOrigins);
        if (config.appUrl) {
          try {
            allowed.add(new URL(config.appUrl).origin);
          } catch {
            // Ignore malformed APP_URL
          }
        }
        if (!config.isProd) {
          if (
            origin.startsWith('http://localhost:') ||
            origin.startsWith('http://127.0.0.1:') ||
            origin.endsWith('.run.app')
          ) {
            callback(null, true);
            return;
          }
        }
        if (allowed.has(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Requested-With'],
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  // robots.txt — intentionally excludes the secret admin path (and never reveals it)
  app.get('/robots.txt', (req, res) => {
    const baseUrl =
      config.appUrl || `${req.protocol}://${req.get('host') || `localhost:${config.port}`}`;
    res.type('text/plain');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        `Sitemap: ${baseUrl.replace(/\/+$/, '')}/sitemap.xml`,
      ].join('\n')
    );
  });

  // sitemap.xml — lists only the public root URL (zero admin entries)
  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = (
      config.appUrl || `${req.protocol}://${req.get('host') || `localhost:${config.port}`}`
    ).replace(/\/+$/, '');
    const today = new Date().toISOString().split('T')[0];
    res.type('application/xml');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`);
  });

  // Safely serve uploaded files with path confinement and nosniff
  app.get('/uploads/:filename', (req, res) => {
    const base = path.basename(req.params.filename || '');
    if (!base || base !== req.params.filename) {
      res.status(400).end();
      return;
    }
    const resolved = path.resolve(config.uploadsDir, base);
    if (!resolved.startsWith(config.uploadsDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // REST API routes
  app.use('/api', createApiRouter());

  // 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isSecretAdminPath = (reqPath: string): boolean => {
    const normalized = reqPath.length > 1 ? reqPath.replace(/\/+$/, '') : reqPath;
    return timingSafeEqualStr(normalized, config.adminPath);
  };

  // Serve frontend (Vite middleware in dev, static dist in prod)
  if (!config.isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use((req, res, next) => {
      if (isSecretAdminPath(req.path)) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      }
      next();
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        let template = fs.readFileSync(path.resolve(config.rootDir, 'index.html'), 'utf-8');
        if (isSecretAdminPath(req.path)) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
          template = template.replace(
            '</head>',
            '    <meta name="robots" content="noindex, nofollow" />\n  </head>'
          );
        }
        template = await vite.transformIndexHtml(url, template);
        const statusCode = req.path === '/' || isSecretAdminPath(req.path) ? 200 : 404;
        res.status(statusCode).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    app.use(express.static(config.distDir, { index: false }));
    app.get('*', (req, res) => {
      const indexPath = path.resolve(config.distDir, 'index.html');
      let html = fs.readFileSync(indexPath, 'utf-8');
      const isAdmin = isSecretAdminPath(req.path);
      if (isAdmin) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        html = html.replace(
          '</head>',
          '    <meta name="robots" content="noindex, nofollow" />\n  </head>'
        );
      }
      const statusCode = req.path === '/' || isAdmin ? 200 : 404;
      res.status(statusCode).set({ 'Content-Type': 'text/html' }).send(html);
    });
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${config.port} (${config.nodeEnv})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
