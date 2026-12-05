import { z } from 'zod';

const SAFE_URL_REGEX = /^(https?:\/\/|mailto:|\/uploads\/|\/src\/assets\/)/i;

export const safeOptionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((val) => val === '' || SAFE_URL_REGEX.test(val), {
    message: 'URL must start with https://, http://, mailto:, or a valid local asset path',
  });

export const safeRequiredUrl = z
  .string()
  .trim()
  .min(1, 'URL is required')
  .max(500)
  .refine((val) => SAFE_URL_REGEX.test(val), {
    message: 'URL must start with https://, http://, or mailto:',
  });

export const stripControlChars = (value: string): string =>
  value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

const cleanText = (max: number, min = 0) =>
  z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().min(min).max(max));

const localizedText = (max: number, requireOne = false) => {
  const base = z.object({
    en: cleanText(max),
    id: cleanText(max),
  });
  if (!requireOne) return base;
  return base.refine((v) => v.en.length > 0 || v.id.length > 0, {
    message: 'Provide text in at least one language (EN or ID)',
  });
};

export const langParamSchema = z.enum(['en', 'id']);

export const loginSchema = z.object({
  username: cleanText(64, 1),
  password: z.string().min(1).max(200),
});

export const setupAdminSchema = z.object({
  username: cleanText(64, 3).refine((u) => /^[a-zA-Z0-9._-]+$/.test(u), {
    message: 'Username may only contain letters, numbers, dots, hyphens, and underscores',
  }),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters long')
    .max(200),
});

export const profileSchema = z.object({
  name: cleanText(100, 1),
  headline: localizedText(160, true),
  tagline: localizedText(240),
  bio: localizedText(2000, true),
  secondary_bio: localizedText(2000),
  location: cleanText(120),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === '' || z.string().email().safeParse(v).success, {
      message: 'Invalid email address',
    }),
  availability: localizedText(180),
  years_experience: cleanText(20),
  projects_shipped: cleanText(20),
  photo_url: safeOptionalUrl,
});

export const seoSchema = z.object({
  title: localizedText(120, true),
  description: localizedText(320, true),
  og_image_url: safeOptionalUrl,
});

export const sectionsUpdateSchema = z.object({
  sections: z
    .array(
      z.object({
        id: z.enum(['hero', 'about', 'skills', 'projects', 'experience', 'certifications', 'contact']),
        label: localizedText(60, true),
        visible: z.boolean(),
        sort_order: z.number().int().min(0).max(50),
      })
    )
    .min(1)
    .max(12),
});

export const skillSchema = z.object({
  name: cleanText(80, 1),
  category: localizedText(60, true),
  level: localizedText(40),
  icon: cleanText(40),
  sort_order: z.number().int().min(0).max(500).optional(),
});

export const projectSchema = z.object({
  title: localizedText(120, true),
  summary: localizedText(300, true),
  description: localizedText(3000),
  category: localizedText(60, true),
  tech_tags: z.array(cleanText(40, 1)).max(12),
  thumbnail_url: safeOptionalUrl,
  live_url: safeOptionalUrl,
  repo_url: safeOptionalUrl,
  year: cleanText(16),
  featured: z.boolean().optional(),
  sort_order: z.number().int().min(0).max(500).optional(),
});

export const reorderIdsSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(200),
});

export const experienceSchema = z.object({
  type: z.enum(['experience', 'education']),
  role: localizedText(140, true),
  organization: cleanText(140, 1),
  location: cleanText(100),
  start_date: cleanText(32, 1),
  end_date: localizedText(32, true),
  description: localizedText(1500),
  sort_order: z.number().int().min(0).max(500).optional(),
});

export const certificationSchema = z.object({
  title: localizedText(160, true),
  issuer: cleanText(120, 1),
  issue_date: cleanText(32, 1),
  credential_id: cleanText(80),
  credential_url: safeOptionalUrl,
  notes: localizedText(500),
  sort_order: z.number().int().min(0).max(500).optional(),
});

export const socialLinkSchema = z.object({
  platform: cleanText(50, 1),
  label: cleanText(120, 1),
  url: safeRequiredUrl,
  icon: cleanText(40),
  sort_order: z.number().int().min(0).max(100).optional(),
});

export const contactMessageSchema = z.object({
  name: cleanText(100, 2),
  email: z.string().trim().email('Please provide a valid email address').max(160),
  subject: cleanText(160),
  body: cleanText(3000, 10),
  website: z.string().max(200).optional(),
});

export const messageReadSchema = z.object({
  is_read: z.boolean(),
});

export const idParamSchema = z.coerce.number().int().positive();
