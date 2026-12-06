import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

function stripWrappingQuotes(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const BCRYPT_HASH_RE = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export function isValidBcryptHash(value: string): boolean {
  return BCRYPT_HASH_RE.test(value);
}

function normalizeAdminPath(raw?: string): string {
  const value = stripWrappingQuotes(raw) || '/x-7f3k2-panel';
  const withSlash = value.startsWith('/') ? value : `/${value}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : '/x-7f3k2-panel';
}

export type DbClientType = 'mysql' | 'sqlite';

function resolveDbClient(): DbClientType {
  const explicit = stripWrappingQuotes(process.env.DB_CLIENT).toLowerCase();
  if (explicit === 'mysql') return 'mysql';
  if (explicit === 'sqlite') return 'sqlite';
  // Use MySQL automatically when DB_HOST or DB_NAME is provided in .env (e.g. Laragon/XAMPP).
  if (stripWrappingQuotes(process.env.DB_HOST) || stripWrappingQuotes(process.env.DB_NAME)) {
    return 'mysql';
  }
  return 'sqlite';
}

const rootDir = process.cwd();
const parsedMaxCvMb = Number(process.env.MAX_CV_SIZE_MB);
const maxCvSizeMb = Number.isFinite(parsedMaxCvMb) && parsedMaxCvMb > 0 ? parsedMaxCvMb : 5;
const parsedDbPort = Number(process.env.DB_PORT);

const isProd = process.env.NODE_ENV === 'production';

export const config = {
  port: isProd ? Number(process.env.PORT) || 3000 : 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  dbClient: resolveDbClient(),
  mysql: {
    host: stripWrappingQuotes(process.env.DB_HOST) || '127.0.0.1',
    port: Number.isFinite(parsedDbPort) && parsedDbPort > 0 ? parsedDbPort : 3306,
    user: stripWrappingQuotes(process.env.DB_USER) || 'root',
    password: stripWrappingQuotes(process.env.DB_PASSWORD),
    database: stripWrappingQuotes(process.env.DB_NAME) || 'portfolio_db',
  },
  adminPath: normalizeAdminPath(process.env.ADMIN_PATH),
  adminUsername: stripWrappingQuotes(process.env.ADMIN_USERNAME) || 'admin',
  adminPasswordHash: stripWrappingQuotes(process.env.ADMIN_PASSWORD_HASH),
  jwtSecret:
    stripWrappingQuotes(process.env.JWT_SECRET) ||
    crypto.randomBytes(32).toString('hex'),
  jwtExpiresInSeconds: 2 * 60 * 60,
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  appUrl: stripWrappingQuotes(process.env.APP_URL),
  defaultContentLang: process.env.DEFAULT_CONTENT_LANG === 'id' ? ('id' as const) : ('en' as const),
  maxCvSizeMb,
  maxCvSizeBytes: Math.round(maxCvSizeMb * 1024 * 1024),
  rootDir,
  dataDir: path.resolve(rootDir, 'data'),
  dbPath: path.resolve(rootDir, 'data', 'portfolio.db'),
  exportCacheDir: path.resolve(rootDir, 'data', 'export-cache'),
  uploadsDir: path.resolve(rootDir, 'uploads'),
  // Stored outside publicly served /uploads and /dist; streamed strictly via API routes.
  cvStorageDir: path.resolve(rootDir, 'storage', 'cv'),
  distDir: path.resolve(rootDir, 'dist'),
};

export const AUTH_COOKIE_NAME = 'portfolio_admin_session';
export const CSRF_COOKIE_NAME = 'portfolio_csrf_token';
