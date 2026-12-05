import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME, config } from './config.ts';

export interface AuthPayload {
  sub: string;
  role: 'admin';
  iat: number;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AuthPayload;
    }
  }
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim() === 'https';
  }
  return req.secure;
}

export function buildCookieHeader(
  name: string,
  value: string,
  options: {
    httpOnly?: boolean;
    secure: boolean;
    maxAgeSeconds: number;
    path?: string;
  }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path || '/'}`,
    `Max-Age=${options.maxAgeSeconds}`,
  ];
  if (options.httpOnly) {
    parts.push('HttpOnly');
  }
  if (options.secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function appendSetCookie(res: Response, cookieStr: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

export function issueSessionCookie(req: Request, res: Response, username: string): string {
  const token = jwt.sign({ sub: username, role: 'admin' }, config.jwtSecret, {
    expiresIn: config.jwtExpiresInSeconds,
    algorithm: 'HS256',
  });
  const secure = isHttpsRequest(req);
  appendSetCookie(
    res,
    buildCookieHeader(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure,
      maxAgeSeconds: config.jwtExpiresInSeconds,
    })
  );
  return token;
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  appendSetCookie(
    res,
    buildCookieHeader(AUTH_COOKIE_NAME, '', {
      httpOnly: true,
      secure,
      maxAgeSeconds: 0,
    })
  );
}

export function ensureCsrfToken(req: Request, res: Response): string {
  const existing = req.cookies?.[CSRF_COOKIE_NAME];
  if (typeof existing === 'string' && existing.length >= 32) {
    return existing;
  }
  const token = crypto.randomBytes(32).toString('hex');
  const secure = isHttpsRequest(req);
  appendSetCookie(
    res,
    buildCookieHeader(CSRF_COOKIE_NAME, token, {
      httpOnly: false,
      secure,
      maxAgeSeconds: config.jwtExpiresInSeconds,
    })
  );
  return token;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyOriginMatch(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsedOrigin = new URL(origin);
    const forwardedHost = req.headers['x-forwarded-host'];
    const hostHeader =
      (typeof forwardedHost === 'string' ? forwardedHost.split(',')[0].trim() : '') ||
      req.headers.host ||
      '';
    if (hostHeader && parsedOrigin.host === hostHeader) {
      return true;
    }
    if (config.corsOrigins.includes(origin)) {
      return true;
    }
    if (config.appUrl && origin === new URL(config.appUrl).origin) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  if (!verifyOriginMatch(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers['x-csrf-token'];
  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    !cookieToken ||
    !timingSafeEqualStr(cookieToken, headerToken)
  ) {
    res.status(403).json({ error: 'Invalid or missing CSRF token. Please refresh and try again.' });
    return;
  }
  next();
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof token !== 'string' || !token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  try {
    const decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
    }) as AuthPayload;
    if (decoded.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    req.admin = decoded;
    next();
  } catch {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

export function noIndexHeader(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  next();
}

// Per-IP login failure lockout tracker (5 failures -> 15 minute lockout)
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const failedLoginMap = new Map<string, { count: number; lockedUntil: number }>();

export function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function checkLoginLockout(req: Request): { locked: boolean; retryAfterSeconds: number } {
  const ip = getClientIp(req);
  const entry = failedLoginMap.get(ip);
  if (!entry) return { locked: false, retryAfterSeconds: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return { locked: true, retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    failedLoginMap.delete(ip);
  }
  return { locked: false, retryAfterSeconds: 0 };
}

export function recordFailedLogin(req: Request): { remaining: number; locked: boolean } {
  const ip = getClientIp(req);
  const current = failedLoginMap.get(ip) || { count: 0, lockedUntil: 0 };
  current.count += 1;
  if (current.count >= MAX_FAILED_ATTEMPTS) {
    current.lockedUntil = Date.now() + LOCKOUT_MS;
    failedLoginMap.set(ip, current);
    return { remaining: 0, locked: true };
  }
  failedLoginMap.set(ip, current);
  return { remaining: MAX_FAILED_ATTEMPTS - current.count, locked: false };
}

export function clearFailedLogins(req: Request): void {
  failedLoginMap.delete(getClientIp(req));
}

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

export const contactRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages sent. Please wait a few minutes before trying again.' },
});

export const routeCheckRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { isAdminRoute: false },
});

export const exportRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many export requests. Please wait a few minutes and try again.' },
});
