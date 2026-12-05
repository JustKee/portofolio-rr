import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { ZodError } from 'zod';
import { AUTH_COOKIE_NAME, config, isValidBcryptHash } from './config.ts';
import { db, getPublishedAt, touchPublishedAt } from './db.ts';
import {
  getOrBuildPortfolioPdf,
  getOrBuildPortfolioPptx,
  sanitizeFileSlug,
  type ExportPortfolioSnapshot,
} from './export.ts';
import { normalizeLang, parseLocalized, serializeLocalized, type Lang } from './i18n.ts';
import {
  checkLoginLockout,
  clearFailedLogins,
  clearSessionCookie,
  contactRateLimiter,
  ensureCsrfToken,
  exportRateLimiter,
  issueSessionCookie,
  loginRateLimiter,
  noIndexHeader,
  recordFailedLogin,
  requireAdminAuth,
  requireCsrf,
  routeCheckRateLimiter,
  timingSafeEqualStr,
} from './middleware.ts';
import {
  imageUpload,
  pdfUpload,
  removePrivateCvIfExists,
  removeUploadIfExists,
  resolvePrivateCvPath,
  saveValidatedImage,
  saveValidatedPrivateCv,
} from './upload.ts';
import {
  certificationSchema,
  contactMessageSchema,
  experienceSchema,
  idParamSchema,
  langParamSchema,
  loginSchema,
  messageReadSchema,
  profileSchema,
  projectSchema,
  reorderIdsSchema,
  sectionsUpdateSchema,
  seoSchema,
  setupAdminSchema,
  skillSchema,
  socialLinkSchema,
} from './validation.ts';

interface RawProfileRow {
  id: number;
  name: string;
  headline: string;
  tagline: string;
  bio: string;
  secondary_bio: string;
  location: string;
  email: string;
  availability: string;
  years_experience: string;
  projects_shipped: string;
  photo_url: string;
  updated_at: string;
}

interface RawSeoRow {
  id: number;
  title: string;
  description: string;
  og_image_url: string;
  updated_at: string;
}

interface RawSkillRow {
  id: number;
  name: string;
  category: string;
  level: string;
  icon: string;
  sort_order: number;
}

interface RawProjectRow {
  id: number;
  title: string;
  summary: string;
  description: string;
  category: string;
  tech_tags: string;
  thumbnail_url: string;
  live_url: string;
  repo_url: string;
  year: string;
  featured: number;
  sort_order: number;
}

interface RawExperienceRow {
  id: number;
  type: 'experience' | 'education';
  role: string;
  organization: string;
  location: string;
  start_date: string;
  end_date: string;
  description: string;
  sort_order: number;
}

interface RawCertificationRow {
  id: number;
  title: string;
  issuer: string;
  issue_date: string;
  credential_id: string;
  credential_url: string;
  notes: string;
  sort_order: number;
}

interface RawSectionRow {
  id: string;
  label: string;
  visible: number;
  sort_order: number;
}

interface RawMessageRow {
  id: number;
  name: string;
  email: string;
  subject: string;
  body: string;
  is_read: number;
  created_at: string;
}

interface RawCvRow {
  lang: Lang;
  stored_filename: string;
  original_filename: string;
  size_bytes: number;
  mime_type: string;
  download_count: number;
  uploaded_at: string;
}

interface AdminUserRow {
  id: number;
  username: string;
  password_hash: string;
}

function formatProfile(row: RawProfileRow) {
  return {
    id: row.id,
    name: row.name,
    headline: parseLocalized(row.headline),
    tagline: parseLocalized(row.tagline),
    bio: parseLocalized(row.bio),
    secondary_bio: parseLocalized(row.secondary_bio),
    location: row.location,
    email: row.email,
    availability: parseLocalized(row.availability),
    years_experience: row.years_experience,
    projects_shipped: row.projects_shipped,
    photo_url: row.photo_url,
    updated_at: row.updated_at,
  };
}

function formatSeo(row: RawSeoRow) {
  return {
    id: row.id,
    title: parseLocalized(row.title),
    description: parseLocalized(row.description),
    og_image_url: row.og_image_url,
    updated_at: row.updated_at,
  };
}

function formatSkill(row: RawSkillRow) {
  return {
    ...row,
    category: parseLocalized(row.category),
    level: parseLocalized(row.level),
  };
}

function formatProject(row: RawProjectRow) {
  let parsedTags: string[] = [];
  try {
    const raw = JSON.parse(row.tech_tags);
    if (Array.isArray(raw)) {
      parsedTags = raw.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    parsedTags = [];
  }
  return {
    ...row,
    title: parseLocalized(row.title),
    summary: parseLocalized(row.summary),
    description: parseLocalized(row.description),
    category: parseLocalized(row.category),
    tech_tags: parsedTags,
    featured: Boolean(row.featured),
  };
}

function formatExperience(row: RawExperienceRow) {
  return {
    ...row,
    role: parseLocalized(row.role),
    end_date: parseLocalized(row.end_date),
    description: parseLocalized(row.description),
  };
}

function formatCertification(row: RawCertificationRow) {
  return {
    ...row,
    title: parseLocalized(row.title),
    notes: parseLocalized(row.notes),
  };
}

function formatSection(row: RawSectionRow) {
  return {
    id: row.id,
    label: parseLocalized(row.label),
    visible: Boolean(row.visible),
    sort_order: row.sort_order,
  };
}

function getCvMetadata(includeStats: boolean) {
  const rows = db.prepare('SELECT * FROM cv_files').all() as RawCvRow[];
  const byLang: Record<Lang, RawCvRow | null> = { en: null, id: null };
  for (const row of rows) {
    if (resolvePrivateCvPath(row.stored_filename)) {
      byLang[row.lang] = row;
    }
  }

  const shape = (row: RawCvRow | null) => {
    if (!row) return null;
    if (!includeStats) {
      return {
        lang: row.lang,
        original_filename: row.original_filename,
        size_bytes: row.size_bytes,
        uploaded_at: row.uploaded_at,
      };
    }
    return {
      lang: row.lang,
      original_filename: row.original_filename,
      size_bytes: row.size_bytes,
      download_count: row.download_count,
      uploaded_at: row.uploaded_at,
    };
  };

  return {
    en: shape(byLang.en),
    id: shape(byLang.id),
  };
}

function getPortfolioSnapshot(includeHidden: boolean) {
  const rawProfile = db.prepare('SELECT * FROM profile WHERE id = 1').get() as RawProfileRow;
  const rawSeo = db.prepare('SELECT * FROM seo_settings WHERE id = 1').get() as RawSeoRow;
  const sectionRows = db
    .prepare(
      includeHidden
        ? 'SELECT * FROM sections ORDER BY sort_order ASC'
        : 'SELECT * FROM sections WHERE visible = 1 ORDER BY sort_order ASC'
    )
    .all() as RawSectionRow[];

  const sections = sectionRows.map(formatSection);
  const visibleSet = new Set(sections.map((s) => s.id));
  const shouldInclude = (id: string) => includeHidden || visibleSet.has(id);

  const skills = shouldInclude('skills')
    ? (db.prepare('SELECT * FROM skills ORDER BY sort_order ASC, id ASC').all() as RawSkillRow[]).map(
        formatSkill
      )
    : [];

  const projects = shouldInclude('projects')
    ? (db.prepare('SELECT * FROM projects ORDER BY sort_order ASC, id DESC').all() as RawProjectRow[]).map(
        formatProject
      )
    : [];

  const experiences = shouldInclude('experience')
    ? (
        db.prepare('SELECT * FROM experiences ORDER BY sort_order ASC, id ASC').all() as RawExperienceRow[]
      ).map(formatExperience)
    : [];

  const certifications = shouldInclude('certifications')
    ? (
        db
          .prepare('SELECT * FROM certifications ORDER BY sort_order ASC, id ASC')
          .all() as RawCertificationRow[]
      ).map(formatCertification)
    : [];

  const social_links = db
    .prepare('SELECT * FROM social_links ORDER BY sort_order ASC, id ASC')
    .all() as Array<{
    id: number;
    platform: string;
    label: string;
    url: string;
    icon: string;
    sort_order: number;
  }>;

  return {
    profile: formatProfile(rawProfile),
    seo: formatSeo(rawSeo),
    sections,
    skills,
    projects,
    experiences,
    certifications,
    social_links,
    cv_files: getCvMetadata(includeHidden),
    max_cv_size_mb: config.maxCvSizeMb,
    last_published_at: getPublishedAt(),
  };
}

function getAdminCredentialState(): {
  source: 'env' | 'db' | 'none';
  username: string;
  passwordHash: string;
  envHashInvalid: boolean;
} {
  const hasRawEnvHash = config.adminPasswordHash.length > 0;
  if (hasRawEnvHash && isValidBcryptHash(config.adminPasswordHash)) {
    return {
      source: 'env',
      username: config.adminUsername,
      passwordHash: config.adminPasswordHash,
      envHashInvalid: false,
    };
  }
  const envHashInvalid = hasRawEnvHash;
  const row = db
    .prepare('SELECT id, username, password_hash FROM admin_users WHERE id = 1')
    .get() as AdminUserRow | undefined;
  if (row) {
    return {
      source: 'db',
      username: row.username,
      passwordHash: row.password_hash,
      envHashInvalid,
    };
  }
  return { source: 'none', username: '', passwordHash: '', envHashInvalid };
}

function handleValidationError(err: unknown, res: Response): boolean {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    res.status(400).json({
      error: first?.message || 'Invalid request data.',
      details: err.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
    return true;
  }
  return false;
}

export function createApiRouter(): Router {
  const router = Router();

  router.get('/portfolio', (_req, res) => {
    const snapshot = getPortfolioSnapshot(false);
    res.setHeader('Cache-Control', 'no-cache');
    res.json(snapshot);
  });

  // Stream language-matched CV PDF from private storage with fallback & download counter.
  router.get('/cv', (req, res) => {
    const requestedLang = normalizeLang(req.query.lang, 'en');
    const fallbackLang: Lang = requestedLang === 'en' ? 'id' : 'en';

    const primary = db
      .prepare('SELECT * FROM cv_files WHERE lang = ?')
      .get(requestedLang) as RawCvRow | undefined;
    const secondary = db
      .prepare('SELECT * FROM cv_files WHERE lang = ?')
      .get(fallbackLang) as RawCvRow | undefined;

    const chosen =
      (primary && resolvePrivateCvPath(primary.stored_filename) ? primary : null) ||
      (secondary && resolvePrivateCvPath(secondary.stored_filename) ? secondary : null);

    if (!chosen) {
      res.status(404).json({ error: 'No CV file has been uploaded yet.' });
      return;
    }

    const filePath = resolvePrivateCvPath(chosen.stored_filename);
    if (!filePath) {
      res.status(404).json({ error: 'CV file not found.' });
      return;
    }

    db.prepare('UPDATE cv_files SET download_count = download_count + 1 WHERE lang = ?').run(
      chosen.lang
    );

    const profileRow = db.prepare('SELECT name FROM profile WHERE id = 1').get() as
      | { name: string }
      | undefined;
    const cleanName = `${sanitizeFileSlug(profileRow?.name || 'Resume')}-CV-${chosen.lang.toUpperCase()}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${cleanName}"`);
    res.sendFile(filePath);
  });

  // Rate-limited, cached PDF & Slides portfolio export endpoints.
  router.get('/export/pdf', exportRateLimiter, async (req, res) => {
    const lang = normalizeLang(req.query.lang, 'en');
    try {
      const snapshot = getPortfolioSnapshot(false) as unknown as ExportPortfolioSnapshot;
      const pdfBuffer = await getOrBuildPortfolioPdf(snapshot, lang);
      const filename = `${sanitizeFileSlug(snapshot.profile.name)}-Portfolio-${lang.toUpperCase()}.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.send(pdfBuffer);
    } catch (err) {
      console.error('PDF export failed:', err);
      res.status(500).json({ error: 'Failed to generate portfolio PDF.' });
    }
  });

  router.get('/export/slides', exportRateLimiter, async (req, res) => {
    const lang = normalizeLang(req.query.lang, 'en');
    try {
      const snapshot = getPortfolioSnapshot(false) as unknown as ExportPortfolioSnapshot;
      const pptxBuffer = await getOrBuildPortfolioPptx(snapshot, lang);
      const filename = `${sanitizeFileSlug(snapshot.profile.name)}-Portfolio-${lang.toUpperCase()}.pptx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(pptxBuffer.length));
      res.send(pptxBuffer);
    } catch (err) {
      console.error('Slides export failed:', err);
      res.status(500).json({ error: 'Failed to generate portfolio slides.' });
    }
  });

  router.post('/contact', contactRateLimiter, (req, res) => {
    try {
      const parsed = contactMessageSchema.parse(req.body);
      if (parsed.website && parsed.website.trim().length > 0) {
        res.status(201).json({ ok: true, message: 'Message received.' });
        return;
      }

      const result = db
        .prepare(
          'INSERT INTO messages (name, email, subject, body, is_read) VALUES (?, ?, ?, ?, 0)'
        )
        .run(parsed.name, parsed.email, parsed.subject, parsed.body);

      res.status(201).json({
        ok: true,
        id: Number(result.lastInsertRowid),
        message: 'Thank you. Your message has been delivered.',
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Unable to send message right now.' });
    }
  });

  router.get('/route-check', routeCheckRateLimiter, noIndexHeader, (req, res) => {
    const rawPath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    const normalized = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;
    const isExactMatch = timingSafeEqualStr(normalized, config.adminPath);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ isAdminRoute: isExactMatch });
  });

  const adminRouter = Router();
  adminRouter.use(noIndexHeader);
  adminRouter.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  adminRouter.get('/auth/csrf', (req, res) => {
    const csrfToken = ensureCsrfToken(req, res);
    res.json({ csrfToken });
  });

  adminRouter.get('/auth/status', (req, res) => {
    const csrfToken = ensureCsrfToken(req, res);
    const credState = getAdminCredentialState();
    const configured = credState.source !== 'none';

    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (typeof token === 'string' && token) {
      try {
        const decoded = jwt.verify(token, config.jwtSecret, {
          algorithms: ['HS256'],
        }) as { sub?: string; role?: string; exp?: number };
        if (decoded.role === 'admin' && decoded.sub) {
          res.json({
            configured,
            source: credState.source,
            envHashInvalid: credState.envHashInvalid,
            authenticated: true,
            username: decoded.sub,
            expiresAt: decoded.exp ? decoded.exp * 1000 : null,
            csrfToken,
          });
          return;
        }
      } catch {
        clearSessionCookie(req, res);
      }
    }

    res.json({
      configured,
      source: credState.source,
      envHashInvalid: credState.envHashInvalid,
      authenticated: false,
      username: null,
      expiresAt: null,
      csrfToken,
    });
  });

  adminRouter.post('/auth/setup', loginRateLimiter, requireCsrf, async (req, res) => {
    try {
      const credState = getAdminCredentialState();
      if (credState.source !== 'none') {
        res.status(409).json({ error: 'Admin account is already configured.' });
        return;
      }
      const parsed = setupAdminSchema.parse(req.body);
      const hash = await bcrypt.hash(parsed.password, 12);

      const inserted = db
        .prepare(
          'INSERT OR IGNORE INTO admin_users (id, username, password_hash) VALUES (1, ?, ?)'
        )
        .run(parsed.username, hash);

      if (inserted.changes === 0) {
        res.status(409).json({ error: 'Admin account is already configured.' });
        return;
      }

      issueSessionCookie(req, res, parsed.username);
      const csrfToken = ensureCsrfToken(req, res);
      res.status(201).json({
        authenticated: true,
        username: parsed.username,
        csrfToken,
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create admin account.' });
    }
  });

  adminRouter.post('/auth/login', loginRateLimiter, requireCsrf, async (req, res) => {
    try {
      const lockout = checkLoginLockout(req);
      if (lockout.locked) {
        const minutes = Math.ceil(lockout.retryAfterSeconds / 60);
        res.setHeader('Retry-After', String(lockout.retryAfterSeconds));
        res.status(429).json({
          error: `Account temporarily locked after repeated failed attempts. Try again in ${minutes} minute(s).`,
        });
        return;
      }

      const credState = getAdminCredentialState();
      if (credState.source === 'none') {
        res.status(400).json({ error: 'Admin account has not been initialized yet.' });
        return;
      }

      const parsed = loginSchema.parse(req.body);
      const usernameMatches = timingSafeEqualStr(
        parsed.username.toLowerCase(),
        credState.username.toLowerCase()
      );
      const passwordMatches = await bcrypt.compare(parsed.password, credState.passwordHash);

      if (!usernameMatches || !passwordMatches) {
        const status = recordFailedLogin(req);
        if (status.locked) {
          res.status(429).json({
            error: 'Too many failed sign-in attempts. Locked out for 15 minutes.',
          });
          return;
        }
        res.status(401).json({
          error: `Invalid credentials. ${status.remaining} attempt(s) remaining before temporary lockout.`,
        });
        return;
      }

      clearFailedLogins(req);
      issueSessionCookie(req, res, credState.username);
      const csrfToken = ensureCsrfToken(req, res);
      res.json({
        authenticated: true,
        username: credState.username,
        expiresAt: Date.now() + config.jwtExpiresInSeconds * 1000,
        csrfToken,
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Authentication error.' });
    }
  });

  adminRouter.post('/auth/logout', requireCsrf, (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  adminRouter.use(requireAdminAuth);
  adminRouter.use(requireCsrf);

  adminRouter.get('/portfolio', (_req, res) => {
    const snapshot = getPortfolioSnapshot(true);
    const unreadCount = (
      db.prepare('SELECT COUNT(*) as c FROM messages WHERE is_read = 0').get() as { c: number }
    ).c;
    res.json({ ...snapshot, unread_messages: unreadCount });
  });

  adminRouter.post('/publish', (_req, res) => {
    const publishedAt = touchPublishedAt();
    res.json({ ok: true, last_published_at: publishedAt });
  });

  adminRouter.put('/profile', (req, res) => {
    try {
      const data = profileSchema.parse(req.body);
      db.prepare(`
        UPDATE profile SET
          name = ?, headline = ?, tagline = ?, bio = ?, secondary_bio = ?,
          location = ?, email = ?, availability = ?, years_experience = ?,
          projects_shipped = ?, photo_url = ?, updated_at = datetime('now')
        WHERE id = 1
      `).run(
        data.name,
        serializeLocalized(data.headline),
        serializeLocalized(data.tagline),
        serializeLocalized(data.bio),
        serializeLocalized(data.secondary_bio),
        data.location,
        data.email,
        serializeLocalized(data.availability),
        data.years_experience,
        data.projects_shipped,
        data.photo_url
      );
      const updated = db.prepare('SELECT * FROM profile WHERE id = 1').get() as RawProfileRow;
      res.json({ profile: formatProfile(updated), last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  adminRouter.put('/seo', (req, res) => {
    try {
      const data = seoSchema.parse(req.body);
      db.prepare(`
        UPDATE seo_settings SET
          title = ?, description = ?, og_image_url = ?, updated_at = datetime('now')
        WHERE id = 1
      `).run(
        serializeLocalized(data.title),
        serializeLocalized(data.description),
        data.og_image_url
      );
      const updated = db.prepare('SELECT * FROM seo_settings WHERE id = 1').get() as RawSeoRow;
      res.json({ seo: formatSeo(updated), last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update SEO settings.' });
    }
  });

  adminRouter.put('/sections', (req, res) => {
    try {
      const { sections } = sectionsUpdateSchema.parse(req.body);
      const stmt = db.prepare(
        'UPDATE sections SET label = ?, visible = ?, sort_order = ? WHERE id = ?'
      );
      const tx = db.transaction(() => {
        for (const s of sections) {
          stmt.run(serializeLocalized(s.label), s.visible ? 1 : 0, s.sort_order, s.id);
        }
      });
      tx();
      const updated = (
        db.prepare('SELECT * FROM sections ORDER BY sort_order ASC').all() as RawSectionRow[]
      ).map(formatSection);
      res.json({ sections: updated, last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update sections.' });
    }
  });

  adminRouter.post('/skills', (req, res) => {
    try {
      const data = skillSchema.parse(req.body);
      const maxOrder = (
        db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM skills').get() as { m: number }
      ).m;
      const result = db
        .prepare(
          'INSERT INTO skills (name, category, level, icon, sort_order) VALUES (?, ?, ?, ?, ?)'
        )
        .run(
          data.name,
          serializeLocalized(data.category),
          serializeLocalized(data.level),
          data.icon || 'Code2',
          data.sort_order ?? maxOrder + 1
        );
      const item = db
        .prepare('SELECT * FROM skills WHERE id = ?')
        .get(result.lastInsertRowid) as RawSkillRow;
      res.status(201).json({ skill: formatSkill(item), last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create skill.' });
    }
  });

  adminRouter.put('/skills/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = skillSchema.parse(req.body);
      const info = db
        .prepare('UPDATE skills SET name = ?, category = ?, level = ?, icon = ? WHERE id = ?')
        .run(
          data.name,
          serializeLocalized(data.category),
          serializeLocalized(data.level),
          data.icon || 'Code2',
          id
        );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Skill not found.' });
        return;
      }
      const item = db.prepare('SELECT * FROM skills WHERE id = ?').get(id) as RawSkillRow;
      res.json({ skill: formatSkill(item), last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update skill.' });
    }
  });

  adminRouter.delete('/skills/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = db.prepare('DELETE FROM skills WHERE id = ?').run(id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Skill not found.' });
        return;
      }
      res.json({ ok: true, last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete skill.' });
    }
  });

  adminRouter.post('/projects', (req, res) => {
    try {
      const data = projectSchema.parse(req.body);
      const maxOrder = (
        db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM projects').get() as { m: number }
      ).m;
      const result = db
        .prepare(`
          INSERT INTO projects (
            title, summary, description, category, tech_tags, thumbnail_url,
            live_url, repo_url, year, featured, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          serializeLocalized(data.title),
          serializeLocalized(data.summary),
          serializeLocalized(data.description),
          serializeLocalized(data.category),
          JSON.stringify(data.tech_tags),
          data.thumbnail_url,
          data.live_url,
          data.repo_url,
          data.year || new Date().getFullYear().toString(),
          data.featured ? 1 : 0,
          data.sort_order ?? maxOrder + 1
        );
      const row = db
        .prepare('SELECT * FROM projects WHERE id = ?')
        .get(result.lastInsertRowid) as RawProjectRow;
      res.status(201).json({ project: formatProject(row), last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create project.' });
    }
  });

  adminRouter.put('/projects/reorder', (req, res) => {
    try {
      const { ids } = reorderIdsSchema.parse(req.body);
      const stmt = db.prepare('UPDATE projects SET sort_order = ? WHERE id = ?');
      const tx = db.transaction(() => {
        ids.forEach((id, idx) => stmt.run(idx, id));
      });
      tx();
      const rows = db
        .prepare('SELECT * FROM projects ORDER BY sort_order ASC, id DESC')
        .all() as RawProjectRow[];
      res.json({ projects: rows.map(formatProject), last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to reorder projects.' });
    }
  });

  adminRouter.put('/projects/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = projectSchema.parse(req.body);
      const info = db
        .prepare(`
          UPDATE projects SET
            title = ?, summary = ?, description = ?, category = ?, tech_tags = ?,
            thumbnail_url = ?, live_url = ?, repo_url = ?, year = ?, featured = ?
          WHERE id = ?
        `)
        .run(
          serializeLocalized(data.title),
          serializeLocalized(data.summary),
          serializeLocalized(data.description),
          serializeLocalized(data.category),
          JSON.stringify(data.tech_tags),
          data.thumbnail_url,
          data.live_url,
          data.repo_url,
          data.year,
          data.featured ? 1 : 0,
          id
        );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as RawProjectRow;
      res.json({ project: formatProject(row), last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update project.' });
    }
  });

  adminRouter.delete('/projects/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const existing = db
        .prepare('SELECT thumbnail_url FROM projects WHERE id = ?')
        .get(id) as { thumbnail_url: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      db.prepare('DELETE FROM projects WHERE id = ?').run(id);
      removeUploadIfExists(existing.thumbnail_url);
      res.json({ ok: true, last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete project.' });
    }
  });

  adminRouter.post('/experiences', (req, res) => {
    try {
      const data = experienceSchema.parse(req.body);
      const maxOrder = (
        db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM experiences').get() as { m: number }
      ).m;
      const result = db
        .prepare(`
          INSERT INTO experiences (
            type, role, organization, location, start_date, end_date, description, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          data.type,
          serializeLocalized(data.role),
          data.organization,
          data.location,
          data.start_date,
          serializeLocalized(data.end_date),
          serializeLocalized(data.description),
          data.sort_order ?? maxOrder + 1
        );
      const item = db
        .prepare('SELECT * FROM experiences WHERE id = ?')
        .get(result.lastInsertRowid) as RawExperienceRow;
      res
        .status(201)
        .json({ experience: formatExperience(item), last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create entry.' });
    }
  });

  adminRouter.put('/experiences/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = experienceSchema.parse(req.body);
      const info = db
        .prepare(`
          UPDATE experiences SET
            type = ?, role = ?, organization = ?, location = ?,
            start_date = ?, end_date = ?, description = ?
          WHERE id = ?
        `)
        .run(
          data.type,
          serializeLocalized(data.role),
          data.organization,
          data.location,
          data.start_date,
          serializeLocalized(data.end_date),
          serializeLocalized(data.description),
          id
        );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Entry not found.' });
        return;
      }
      const item = db
        .prepare('SELECT * FROM experiences WHERE id = ?')
        .get(id) as RawExperienceRow;
      res.json({ experience: formatExperience(item), last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update entry.' });
    }
  });

  adminRouter.delete('/experiences/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = db.prepare('DELETE FROM experiences WHERE id = ?').run(id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Entry not found.' });
        return;
      }
      res.json({ ok: true, last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete entry.' });
    }
  });

  adminRouter.post('/certifications', (req, res) => {
    try {
      const data = certificationSchema.parse(req.body);
      const maxOrder = (
        db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM certifications').get() as {
          m: number;
        }
      ).m;
      const result = db
        .prepare(`
          INSERT INTO certifications (
            title, issuer, issue_date, credential_id, credential_url, notes, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          serializeLocalized(data.title),
          data.issuer,
          data.issue_date,
          data.credential_id,
          data.credential_url,
          serializeLocalized(data.notes),
          data.sort_order ?? maxOrder + 1
        );
      const item = db
        .prepare('SELECT * FROM certifications WHERE id = ?')
        .get(result.lastInsertRowid) as RawCertificationRow;
      res.status(201).json({
        certification: formatCertification(item),
        last_published_at: touchPublishedAt(),
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create certification.' });
    }
  });

  adminRouter.put('/certifications/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = certificationSchema.parse(req.body);
      const info = db
        .prepare(`
          UPDATE certifications SET
            title = ?, issuer = ?, issue_date = ?, credential_id = ?, credential_url = ?, notes = ?
          WHERE id = ?
        `)
        .run(
          serializeLocalized(data.title),
          data.issuer,
          data.issue_date,
          data.credential_id,
          data.credential_url,
          serializeLocalized(data.notes),
          id
        );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Certification not found.' });
        return;
      }
      const item = db
        .prepare('SELECT * FROM certifications WHERE id = ?')
        .get(id) as RawCertificationRow;
      res.json({
        certification: formatCertification(item),
        last_published_at: touchPublishedAt(),
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update certification.' });
    }
  });

  adminRouter.delete('/certifications/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = db.prepare('DELETE FROM certifications WHERE id = ?').run(id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Certification not found.' });
        return;
      }
      res.json({ ok: true, last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete certification.' });
    }
  });

  adminRouter.post('/socials', (req, res) => {
    try {
      const data = socialLinkSchema.parse(req.body);
      const maxOrder = (
        db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM social_links').get() as {
          m: number;
        }
      ).m;
      const result = db
        .prepare(
          'INSERT INTO social_links (platform, label, url, icon, sort_order) VALUES (?, ?, ?, ?, ?)'
        )
        .run(
          data.platform,
          data.label,
          data.url,
          data.icon || 'Globe',
          data.sort_order ?? maxOrder + 1
        );
      const item = db
        .prepare('SELECT * FROM social_links WHERE id = ?')
        .get(result.lastInsertRowid);
      res.status(201).json({ social: item, last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create social link.' });
    }
  });

  adminRouter.put('/socials/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = socialLinkSchema.parse(req.body);
      const info = db
        .prepare('UPDATE social_links SET platform = ?, label = ?, url = ?, icon = ? WHERE id = ?')
        .run(data.platform, data.label, data.url, data.icon || 'Globe', id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Social link not found.' });
        return;
      }
      const item = db.prepare('SELECT * FROM social_links WHERE id = ?').get(id);
      res.json({ social: item, last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update social link.' });
    }
  });

  adminRouter.delete('/socials/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = db.prepare('DELETE FROM social_links WHERE id = ?').run(id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Social link not found.' });
        return;
      }
      res.json({ ok: true, last_published_at: touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete social link.' });
    }
  });

  adminRouter.get('/messages', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM messages ORDER BY created_at DESC, id DESC')
      .all() as RawMessageRow[];
    res.json({
      messages: rows.map((m) => ({ ...m, is_read: Boolean(m.is_read) })),
    });
  });

  adminRouter.patch('/messages/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const { is_read } = messageReadSchema.parse(req.body);
      const info = db
        .prepare('UPDATE messages SET is_read = ? WHERE id = ?')
        .run(is_read ? 1 : 0, id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(id) as RawMessageRow;
      res.json({ message: { ...row, is_read: Boolean(row.is_read) } });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update message.' });
    }
  });

  adminRouter.delete('/messages/:id', (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = db.prepare('DELETE FROM messages WHERE id = ?').run(id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete message.' });
    }
  });

  adminRouter.post('/upload/image', (req, res) => {
    imageUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Image upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }
      try {
        const saved = saveValidatedImage(req.file);
        res.status(201).json(saved);
      } catch (saveErr) {
        const message = saveErr instanceof Error ? saveErr.message : 'Invalid image file.';
        res.status(400).json({ error: message });
      }
    });
  });

  // Dedicated per-language private CV management routes.
  adminRouter.get('/cv', (_req, res) => {
    res.json({ cv_files: getCvMetadata(true), max_cv_size_mb: config.maxCvSizeMb });
  });

  adminRouter.get('/cv/:lang/preview', (req, res) => {
    const parsedLang = langParamSchema.safeParse(req.params.lang);
    if (!parsedLang.success) {
      res.status(400).json({ error: 'Language must be en or id.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM cv_files WHERE lang = ?')
      .get(parsedLang.data) as RawCvRow | undefined;
    const filePath = row ? resolvePrivateCvPath(row.stored_filename) : null;
    if (!row || !filePath) {
      res.status(404).json({ error: 'No CV uploaded for this language.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${row.original_filename.replace(/"/g, '')}"`
    );
    res.sendFile(filePath);
  });

  adminRouter.post('/cv/:lang', (req, res) => {
    const parsedLang = langParamSchema.safeParse(req.params.lang);
    if (!parsedLang.success) {
      res.status(400).json({ error: 'Language must be en or id.' });
      return;
    }
    const lang = parsedLang.data;

    pdfUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const code = (err as { code?: string })?.code;
        if (code === 'LIMIT_FILE_SIZE') {
          res
            .status(413)
            .json({ error: `CV file is too large. Maximum size is ${config.maxCvSizeMb} MB.` });
          return;
        }
        const message = err instanceof Error ? err.message : 'CV upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No PDF file provided.' });
        return;
      }
      try {
        const previous = db
          .prepare('SELECT stored_filename, download_count FROM cv_files WHERE lang = ?')
          .get(lang) as { stored_filename: string; download_count: number } | undefined;

        const saved = saveValidatedPrivateCv(req.file, lang);

        db.prepare(`
          INSERT OR REPLACE INTO cv_files (
            lang, stored_filename, original_filename, size_bytes, mime_type, download_count, uploaded_at
          ) VALUES (?, ?, ?, ?, 'application/pdf', ?, datetime('now'))
        `).run(
          lang,
          saved.storedFilename,
          saved.originalFilename,
          saved.sizeBytes,
          previous?.download_count ?? 0
        );

        if (previous?.stored_filename && previous.stored_filename !== saved.storedFilename) {
          removePrivateCvIfExists(previous.stored_filename);
        }

        res.status(201).json({
          cv_files: getCvMetadata(true),
          last_published_at: touchPublishedAt(),
        });
      } catch (saveErr) {
        const message = saveErr instanceof Error ? saveErr.message : 'Invalid PDF file.';
        res.status(400).json({ error: message });
      }
    });
  });

  adminRouter.delete('/cv/:lang', (req, res) => {
    const parsedLang = langParamSchema.safeParse(req.params.lang);
    if (!parsedLang.success) {
      res.status(400).json({ error: 'Language must be en or id.' });
      return;
    }
    const lang = parsedLang.data;
    const previous = db
      .prepare('SELECT stored_filename FROM cv_files WHERE lang = ?')
      .get(lang) as { stored_filename: string } | undefined;

    db.prepare('DELETE FROM cv_files WHERE lang = ?').run(lang);
    if (previous?.stored_filename) {
      removePrivateCvIfExists(previous.stored_filename);
    }

    res.json({
      ok: true,
      cv_files: getCvMetadata(true),
      last_published_at: touchPublishedAt(),
    });
  });

  adminRouter.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Server error.';
    res.status(500).json({ error: message });
  });

  router.use('/admin', adminRouter);

  return router;
}
