import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { ZodError } from 'zod';
import { AUTH_COOKIE_NAME, config, isValidBcryptHash } from './config.ts';
import {
  db,
  getPublishedAt,
  insertIgnoreRow,
  nowIso,
  touchPublishedAt,
  upsertRow,
} from './db.ts';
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

interface RawSocialRow {
  id: number;
  platform: string;
  label: string;
  url: string;
  icon: string;
  sort_order: number;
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

async function getCvMetadata(includeStats: boolean) {
  const rows = await db.queryAll<RawCvRow>('SELECT * FROM cv_files');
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
        size_bytes: Number(row.size_bytes),
        uploaded_at: row.uploaded_at,
      };
    }
    return {
      lang: row.lang,
      original_filename: row.original_filename,
      size_bytes: Number(row.size_bytes),
      download_count: Number(row.download_count),
      uploaded_at: row.uploaded_at,
    };
  };

  return {
    en: shape(byLang.en),
    id: shape(byLang.id),
  };
}

async function getPortfolioSnapshot(includeHidden: boolean) {
  const [rawProfile, rawSeo, sectionRows] = await Promise.all([
    db.queryOne<RawProfileRow>('SELECT * FROM profile WHERE id = 1'),
    db.queryOne<RawSeoRow>('SELECT * FROM seo_settings WHERE id = 1'),
    db.queryAll<RawSectionRow>(
      includeHidden
        ? 'SELECT * FROM sections ORDER BY sort_order ASC'
        : 'SELECT * FROM sections WHERE visible = 1 ORDER BY sort_order ASC'
    ),
  ]);

  if (!rawProfile || !rawSeo) {
    throw new Error('Portfolio database has not been seeded yet.');
  }

  const sections = sectionRows.map(formatSection);
  const visibleSet = new Set(sections.map((s) => s.id));
  const shouldInclude = (id: string) => includeHidden || visibleSet.has(id);

  const [skillRows, projectRows, expRows, certRows, social_links, cv_files, last_published_at] =
    await Promise.all([
      shouldInclude('skills')
        ? db.queryAll<RawSkillRow>('SELECT * FROM skills ORDER BY sort_order ASC, id ASC')
        : Promise.resolve([] as RawSkillRow[]),
      shouldInclude('projects')
        ? db.queryAll<RawProjectRow>('SELECT * FROM projects ORDER BY sort_order ASC, id DESC')
        : Promise.resolve([] as RawProjectRow[]),
      shouldInclude('experience')
        ? db.queryAll<RawExperienceRow>('SELECT * FROM experiences ORDER BY sort_order ASC, id ASC')
        : Promise.resolve([] as RawExperienceRow[]),
      shouldInclude('certifications')
        ? db.queryAll<RawCertificationRow>(
            'SELECT * FROM certifications ORDER BY sort_order ASC, id ASC'
          )
        : Promise.resolve([] as RawCertificationRow[]),
      db.queryAll<RawSocialRow>('SELECT * FROM social_links ORDER BY sort_order ASC, id ASC'),
      getCvMetadata(includeHidden),
      getPublishedAt(),
    ]);

  return {
    profile: formatProfile(rawProfile),
    seo: formatSeo(rawSeo),
    sections,
    skills: skillRows.map(formatSkill),
    projects: projectRows.map(formatProject),
    experiences: expRows.map(formatExperience),
    certifications: certRows.map(formatCertification),
    social_links,
    cv_files,
    max_cv_size_mb: config.maxCvSizeMb,
    last_published_at,
  };
}

async function getAdminCredentialState(): Promise<{
  source: 'env' | 'db' | 'none';
  username: string;
  passwordHash: string;
  envHashInvalid: boolean;
}> {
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
  const row = await db.queryOne<AdminUserRow>(
    'SELECT id, username, password_hash FROM admin_users WHERE id = 1'
  );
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

  router.get('/portfolio', async (_req, res) => {
    try {
      const snapshot = await getPortfolioSnapshot(false);
      res.setHeader('Cache-Control', 'no-cache');
      res.json(snapshot);
    } catch (err) {
      console.error('Failed to load portfolio:', err);
      res.status(500).json({ error: 'Unable to load portfolio data.' });
    }
  });

  // Stream language-matched CV PDF from private storage with fallback & download counter.
  router.get('/cv', async (req, res) => {
    try {
      const requestedLang = normalizeLang(req.query.lang, 'en');
      const fallbackLang: Lang = requestedLang === 'en' ? 'id' : 'en';

      const [primary, secondary] = await Promise.all([
        db.queryOne<RawCvRow>('SELECT * FROM cv_files WHERE lang = ?', [requestedLang]),
        db.queryOne<RawCvRow>('SELECT * FROM cv_files WHERE lang = ?', [fallbackLang]),
      ]);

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

      await db.execute('UPDATE cv_files SET download_count = download_count + 1 WHERE lang = ?', [
        chosen.lang,
      ]);

      const profileRow = await db.queryOne<{ name: string }>(
        'SELECT name FROM profile WHERE id = 1'
      );
      const cleanName = `${sanitizeFileSlug(profileRow?.name || 'Resume')}-CV-${chosen.lang.toUpperCase()}.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `attachment; filename="${cleanName}"`);
      res.sendFile(filePath);
    } catch (err) {
      console.error('CV download failed:', err);
      res.status(500).json({ error: 'Unable to download CV right now.' });
    }
  });

  // Rate-limited, cached PDF & Slides portfolio export endpoints.
  router.get('/export/pdf', exportRateLimiter, async (req, res) => {
    const lang = normalizeLang(req.query.lang, 'en');
    try {
      const snapshot = (await getPortfolioSnapshot(false)) as unknown as ExportPortfolioSnapshot;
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
      const snapshot = (await getPortfolioSnapshot(false)) as unknown as ExportPortfolioSnapshot;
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

  router.post('/contact', contactRateLimiter, async (req, res) => {
    try {
      const parsed = contactMessageSchema.parse(req.body);
      if (parsed.website && parsed.website.trim().length > 0) {
        res.status(201).json({ ok: true, message: 'Message received.' });
        return;
      }

      const result = await db.execute(
        'INSERT INTO messages (name, email, subject, body, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)',
        [parsed.name, parsed.email, parsed.subject, parsed.body, nowIso()]
      );

      res.status(201).json({
        ok: true,
        id: Number(result.insertId),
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

  adminRouter.get('/auth/status', async (req, res) => {
    try {
      const csrfToken = ensureCsrfToken(req, res);
      const credState = await getAdminCredentialState();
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
    } catch (err) {
      console.error('Auth status check failed:', err);
      res.status(500).json({ error: 'Unable to verify authentication status.' });
    }
  });

  adminRouter.post('/auth/setup', loginRateLimiter, requireCsrf, async (req, res) => {
    try {
      const credState = await getAdminCredentialState();
      if (credState.source !== 'none') {
        res.status(409).json({ error: 'Admin account is already configured.' });
        return;
      }
      const parsed = setupAdminSchema.parse(req.body);
      const hash = await bcrypt.hash(parsed.password, 12);
      const now = nowIso();

      const inserted = await insertIgnoreRow(db, 'admin_users', {
        id: 1,
        username: parsed.username,
        password_hash: hash,
        created_at: now,
        updated_at: now,
      });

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

      const credState = await getAdminCredentialState();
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

  adminRouter.get('/portfolio', async (_req, res) => {
    try {
      const [snapshot, unreadRow] = await Promise.all([
        getPortfolioSnapshot(true),
        db.queryOne<{ c: number | string }>('SELECT COUNT(*) as c FROM messages WHERE is_read = 0'),
      ]);
      res.json({ ...snapshot, unread_messages: Number(unreadRow?.c ?? 0) });
    } catch (err) {
      console.error('Failed to load admin portfolio:', err);
      res.status(500).json({ error: 'Failed to load workspace data.' });
    }
  });

  adminRouter.post('/publish', async (_req, res) => {
    try {
      const publishedAt = await touchPublishedAt();
      res.json({ ok: true, last_published_at: publishedAt });
    } catch (err) {
      console.error('Publish failed:', err);
      res.status(500).json({ error: 'Failed to publish changes.' });
    }
  });

  adminRouter.put('/profile', async (req, res) => {
    try {
      const data = profileSchema.parse(req.body);
      await db.execute(
        `UPDATE profile SET
          name = ?, headline = ?, tagline = ?, bio = ?, secondary_bio = ?,
          location = ?, email = ?, availability = ?, years_experience = ?,
          projects_shipped = ?, photo_url = ?, updated_at = ?
        WHERE id = 1`,
        [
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
          data.photo_url,
          nowIso(),
        ]
      );
      const updated = await db.queryOne<RawProfileRow>('SELECT * FROM profile WHERE id = 1');
      if (!updated) {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
      res.json({ profile: formatProfile(updated), last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  adminRouter.put('/seo', async (req, res) => {
    try {
      const data = seoSchema.parse(req.body);
      await db.execute(
        `UPDATE seo_settings SET
          title = ?, description = ?, og_image_url = ?, updated_at = ?
        WHERE id = 1`,
        [
          serializeLocalized(data.title),
          serializeLocalized(data.description),
          data.og_image_url,
          nowIso(),
        ]
      );
      const updated = await db.queryOne<RawSeoRow>('SELECT * FROM seo_settings WHERE id = 1');
      if (!updated) {
        res.status(404).json({ error: 'SEO settings not found.' });
        return;
      }
      res.json({ seo: formatSeo(updated), last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update SEO settings.' });
    }
  });

  adminRouter.put('/sections', async (req, res) => {
    try {
      const { sections } = sectionsUpdateSchema.parse(req.body);
      await db.transaction(async (tx) => {
        for (const s of sections) {
          await tx.execute(
            'UPDATE sections SET label = ?, visible = ?, sort_order = ? WHERE id = ?',
            [serializeLocalized(s.label), s.visible ? 1 : 0, s.sort_order, s.id]
          );
        }
      });
      const updated = (
        await db.queryAll<RawSectionRow>('SELECT * FROM sections ORDER BY sort_order ASC')
      ).map(formatSection);
      res.json({ sections: updated, last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update sections.' });
    }
  });

  adminRouter.post('/skills', async (req, res) => {
    try {
      const data = skillSchema.parse(req.body);
      const maxRow = await db.queryOne<{ m: number | string }>(
        'SELECT COALESCE(MAX(sort_order), -1) as m FROM skills'
      );
      const maxOrder = Number(maxRow?.m ?? -1);
      const result = await db.execute(
        'INSERT INTO skills (name, category, level, icon, sort_order) VALUES (?, ?, ?, ?, ?)',
        [
          data.name,
          serializeLocalized(data.category),
          serializeLocalized(data.level),
          data.icon || 'Code2',
          data.sort_order ?? maxOrder + 1,
        ]
      );
      const item = await db.queryOne<RawSkillRow>('SELECT * FROM skills WHERE id = ?', [
        result.insertId,
      ]);
      if (!item) {
        res.status(500).json({ error: 'Failed to load created skill.' });
        return;
      }
      res.status(201).json({ skill: formatSkill(item), last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create skill.' });
    }
  });

  adminRouter.put('/skills/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = skillSchema.parse(req.body);
      const info = await db.execute(
        'UPDATE skills SET name = ?, category = ?, level = ?, icon = ? WHERE id = ?',
        [
          data.name,
          serializeLocalized(data.category),
          serializeLocalized(data.level),
          data.icon || 'Code2',
          id,
        ]
      );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Skill not found.' });
        return;
      }
      const item = await db.queryOne<RawSkillRow>('SELECT * FROM skills WHERE id = ?', [id]);
      if (!item) {
        res.status(404).json({ error: 'Skill not found.' });
        return;
      }
      res.json({ skill: formatSkill(item), last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update skill.' });
    }
  });

  adminRouter.delete('/skills/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = await db.execute('DELETE FROM skills WHERE id = ?', [id]);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Skill not found.' });
        return;
      }
      res.json({ ok: true, last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete skill.' });
    }
  });

  adminRouter.post('/projects', async (req, res) => {
    try {
      const data = projectSchema.parse(req.body);
      const maxRow = await db.queryOne<{ m: number | string }>(
        'SELECT COALESCE(MAX(sort_order), -1) as m FROM projects'
      );
      const maxOrder = Number(maxRow?.m ?? -1);
      const result = await db.execute(
        `INSERT INTO projects (
          title, summary, description, category, tech_tags, thumbnail_url,
          live_url, repo_url, year, featured, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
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
          data.sort_order ?? maxOrder + 1,
        ]
      );
      const row = await db.queryOne<RawProjectRow>('SELECT * FROM projects WHERE id = ?', [
        result.insertId,
      ]);
      if (!row) {
        res.status(500).json({ error: 'Failed to load created project.' });
        return;
      }
      res
        .status(201)
        .json({ project: formatProject(row), last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create project.' });
    }
  });

  adminRouter.put('/projects/reorder', async (req, res) => {
    try {
      const { ids } = reorderIdsSchema.parse(req.body);
      await db.transaction(async (tx) => {
        for (let idx = 0; idx < ids.length; idx += 1) {
          await tx.execute('UPDATE projects SET sort_order = ? WHERE id = ?', [idx, ids[idx]]);
        }
      });
      const rows = await db.queryAll<RawProjectRow>(
        'SELECT * FROM projects ORDER BY sort_order ASC, id DESC'
      );
      res.json({
        projects: rows.map(formatProject),
        last_published_at: await touchPublishedAt(),
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to reorder projects.' });
    }
  });

  adminRouter.put('/projects/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = projectSchema.parse(req.body);
      const info = await db.execute(
        `UPDATE projects SET
          title = ?, summary = ?, description = ?, category = ?, tech_tags = ?,
          thumbnail_url = ?, live_url = ?, repo_url = ?, year = ?, featured = ?
        WHERE id = ?`,
        [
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
          id,
        ]
      );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      const row = await db.queryOne<RawProjectRow>('SELECT * FROM projects WHERE id = ?', [id]);
      if (!row) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      res.json({ project: formatProject(row), last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update project.' });
    }
  });

  adminRouter.delete('/projects/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const existing = await db.queryOne<{ thumbnail_url: string }>(
        'SELECT thumbnail_url FROM projects WHERE id = ?',
        [id]
      );
      if (!existing) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      await db.execute('DELETE FROM projects WHERE id = ?', [id]);
      removeUploadIfExists(existing.thumbnail_url);
      res.json({ ok: true, last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete project.' });
    }
  });

  adminRouter.post('/experiences', async (req, res) => {
    try {
      const data = experienceSchema.parse(req.body);
      const maxRow = await db.queryOne<{ m: number | string }>(
        'SELECT COALESCE(MAX(sort_order), -1) as m FROM experiences'
      );
      const maxOrder = Number(maxRow?.m ?? -1);
      const result = await db.execute(
        `INSERT INTO experiences (
          type, role, organization, location, start_date, end_date, description, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.type,
          serializeLocalized(data.role),
          data.organization,
          data.location,
          data.start_date,
          serializeLocalized(data.end_date),
          serializeLocalized(data.description),
          data.sort_order ?? maxOrder + 1,
        ]
      );
      const item = await db.queryOne<RawExperienceRow>('SELECT * FROM experiences WHERE id = ?', [
        result.insertId,
      ]);
      if (!item) {
        res.status(500).json({ error: 'Failed to load created entry.' });
        return;
      }
      res.status(201).json({
        experience: formatExperience(item),
        last_published_at: await touchPublishedAt(),
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create entry.' });
    }
  });

  adminRouter.put('/experiences/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = experienceSchema.parse(req.body);
      const info = await db.execute(
        `UPDATE experiences SET
          type = ?, role = ?, organization = ?, location = ?,
          start_date = ?, end_date = ?, description = ?
        WHERE id = ?`,
        [
          data.type,
          serializeLocalized(data.role),
          data.organization,
          data.location,
          data.start_date,
          serializeLocalized(data.end_date),
          serializeLocalized(data.description),
          id,
        ]
      );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Entry not found.' });
        return;
      }
      const item = await db.queryOne<RawExperienceRow>('SELECT * FROM experiences WHERE id = ?', [
        id,
      ]);
      if (!item) {
        res.status(404).json({ error: 'Entry not found.' });
        return;
      }
      res.json({
        experience: formatExperience(item),
        last_published_at: await touchPublishedAt(),
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update entry.' });
    }
  });

  adminRouter.delete('/experiences/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = await db.execute('DELETE FROM experiences WHERE id = ?', [id]);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Entry not found.' });
        return;
      }
      res.json({ ok: true, last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete entry.' });
    }
  });

  adminRouter.post('/certifications', async (req, res) => {
    try {
      const data = certificationSchema.parse(req.body);
      const maxRow = await db.queryOne<{ m: number | string }>(
        'SELECT COALESCE(MAX(sort_order), -1) as m FROM certifications'
      );
      const maxOrder = Number(maxRow?.m ?? -1);
      const result = await db.execute(
        `INSERT INTO certifications (
          title, issuer, issue_date, credential_id, credential_url, notes, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          serializeLocalized(data.title),
          data.issuer,
          data.issue_date,
          data.credential_id,
          data.credential_url,
          serializeLocalized(data.notes),
          data.sort_order ?? maxOrder + 1,
        ]
      );
      const item = await db.queryOne<RawCertificationRow>(
        'SELECT * FROM certifications WHERE id = ?',
        [result.insertId]
      );
      if (!item) {
        res.status(500).json({ error: 'Failed to load created certification.' });
        return;
      }
      res.status(201).json({
        certification: formatCertification(item),
        last_published_at: await touchPublishedAt(),
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create certification.' });
    }
  });

  adminRouter.put('/certifications/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = certificationSchema.parse(req.body);
      const info = await db.execute(
        `UPDATE certifications SET
          title = ?, issuer = ?, issue_date = ?, credential_id = ?, credential_url = ?, notes = ?
        WHERE id = ?`,
        [
          serializeLocalized(data.title),
          data.issuer,
          data.issue_date,
          data.credential_id,
          data.credential_url,
          serializeLocalized(data.notes),
          id,
        ]
      );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Certification not found.' });
        return;
      }
      const item = await db.queryOne<RawCertificationRow>(
        'SELECT * FROM certifications WHERE id = ?',
        [id]
      );
      if (!item) {
        res.status(404).json({ error: 'Certification not found.' });
        return;
      }
      res.json({
        certification: formatCertification(item),
        last_published_at: await touchPublishedAt(),
      });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update certification.' });
    }
  });

  adminRouter.delete('/certifications/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = await db.execute('DELETE FROM certifications WHERE id = ?', [id]);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Certification not found.' });
        return;
      }
      res.json({ ok: true, last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete certification.' });
    }
  });

  adminRouter.post('/socials', async (req, res) => {
    try {
      const data = socialLinkSchema.parse(req.body);
      const maxRow = await db.queryOne<{ m: number | string }>(
        'SELECT COALESCE(MAX(sort_order), -1) as m FROM social_links'
      );
      const maxOrder = Number(maxRow?.m ?? -1);
      const result = await db.execute(
        'INSERT INTO social_links (platform, label, url, icon, sort_order) VALUES (?, ?, ?, ?, ?)',
        [
          data.platform,
          data.label,
          data.url,
          data.icon || 'Globe',
          data.sort_order ?? maxOrder + 1,
        ]
      );
      const item = await db.queryOne<RawSocialRow>('SELECT * FROM social_links WHERE id = ?', [
        result.insertId,
      ]);
      res.status(201).json({ social: item, last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to create social link.' });
    }
  });

  adminRouter.put('/socials/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const data = socialLinkSchema.parse(req.body);
      const info = await db.execute(
        'UPDATE social_links SET platform = ?, label = ?, url = ?, icon = ? WHERE id = ?',
        [data.platform, data.label, data.url, data.icon || 'Globe', id]
      );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Social link not found.' });
        return;
      }
      const item = await db.queryOne<RawSocialRow>('SELECT * FROM social_links WHERE id = ?', [id]);
      res.json({ social: item, last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update social link.' });
    }
  });

  adminRouter.delete('/socials/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = await db.execute('DELETE FROM social_links WHERE id = ?', [id]);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Social link not found.' });
        return;
      }
      res.json({ ok: true, last_published_at: await touchPublishedAt() });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to delete social link.' });
    }
  });

  adminRouter.get('/messages', async (_req, res) => {
    try {
      const rows = await db.queryAll<RawMessageRow>(
        'SELECT * FROM messages ORDER BY created_at DESC, id DESC'
      );
      res.json({
        messages: rows.map((m) => ({ ...m, is_read: Boolean(m.is_read) })),
      });
    } catch (err) {
      console.error('Failed to load messages:', err);
      res.status(500).json({ error: 'Failed to load messages.' });
    }
  });

  adminRouter.patch('/messages/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const { is_read } = messageReadSchema.parse(req.body);
      const info = await db.execute('UPDATE messages SET is_read = ? WHERE id = ?', [
        is_read ? 1 : 0,
        id,
      ]);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      const row = await db.queryOne<RawMessageRow>('SELECT * FROM messages WHERE id = ?', [id]);
      if (!row) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      res.json({ message: { ...row, is_read: Boolean(row.is_read) } });
    } catch (err) {
      if (handleValidationError(err, res)) return;
      res.status(500).json({ error: 'Failed to update message.' });
    }
  });

  adminRouter.delete('/messages/:id', async (req, res) => {
    try {
      const id = idParamSchema.parse(req.params.id);
      const info = await db.execute('DELETE FROM messages WHERE id = ?', [id]);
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
  adminRouter.get('/cv', async (_req, res) => {
    try {
      res.json({ cv_files: await getCvMetadata(true), max_cv_size_mb: config.maxCvSizeMb });
    } catch (err) {
      console.error('Failed to list CV files:', err);
      res.status(500).json({ error: 'Failed to load CV metadata.' });
    }
  });

  adminRouter.get('/cv/:lang/preview', async (req, res) => {
    try {
      const parsedLang = langParamSchema.safeParse(req.params.lang);
      if (!parsedLang.success) {
        res.status(400).json({ error: 'Language must be en or id.' });
        return;
      }
      const row = await db.queryOne<RawCvRow>('SELECT * FROM cv_files WHERE lang = ?', [
        parsedLang.data,
      ]);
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
    } catch (err) {
      console.error('CV preview failed:', err);
      res.status(500).json({ error: 'Unable to preview CV right now.' });
    }
  });

  adminRouter.post('/cv/:lang', (req, res) => {
    const parsedLang = langParamSchema.safeParse(req.params.lang);
    if (!parsedLang.success) {
      res.status(400).json({ error: 'Language must be en or id.' });
      return;
    }
    const lang = parsedLang.data;

    pdfUpload.single('file')(req, res, async (err: unknown) => {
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
        const previous = await db.queryOne<{ stored_filename: string; download_count: number }>(
          'SELECT stored_filename, download_count FROM cv_files WHERE lang = ?',
          [lang]
        );

        const saved = saveValidatedPrivateCv(req.file, lang);

        await upsertRow(
          db,
          'cv_files',
          {
            lang,
            stored_filename: saved.storedFilename,
            original_filename: saved.originalFilename,
            size_bytes: saved.sizeBytes,
            mime_type: 'application/pdf',
            download_count: Number(previous?.download_count ?? 0),
            uploaded_at: nowIso(),
          },
          'lang'
        );

        if (previous?.stored_filename && previous.stored_filename !== saved.storedFilename) {
          removePrivateCvIfExists(previous.stored_filename);
        }

        const [cv_files, last_published_at] = await Promise.all([
          getCvMetadata(true),
          touchPublishedAt(),
        ]);

        res.status(201).json({ cv_files, last_published_at });
      } catch (saveErr) {
        const message = saveErr instanceof Error ? saveErr.message : 'Invalid PDF file.';
        res.status(400).json({ error: message });
      }
    });
  });

  adminRouter.delete('/cv/:lang', async (req, res) => {
    try {
      const parsedLang = langParamSchema.safeParse(req.params.lang);
      if (!parsedLang.success) {
        res.status(400).json({ error: 'Language must be en or id.' });
        return;
      }
      const lang = parsedLang.data;
      const previous = await db.queryOne<{ stored_filename: string }>(
        'SELECT stored_filename FROM cv_files WHERE lang = ?',
        [lang]
      );

      await db.execute('DELETE FROM cv_files WHERE lang = ?', [lang]);
      if (previous?.stored_filename) {
        removePrivateCvIfExists(previous.stored_filename);
      }

      const [cv_files, last_published_at] = await Promise.all([
        getCvMetadata(true),
        touchPublishedAt(),
      ]);

      res.json({ ok: true, cv_files, last_published_at });
    } catch (err) {
      console.error('CV delete failed:', err);
      res.status(500).json({ error: 'Failed to delete CV file.' });
    }
  });

  adminRouter.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Server error.';
    res.status(500).json({ error: message });
  });

  router.use('/admin', adminRouter);

  return router;
}
