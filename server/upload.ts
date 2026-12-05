import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { config } from './config.ts';
import type { Lang } from './i18n.ts';

const IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const PDF_MIME = 'application/pdf';

const memoryStorage = multer.memoryStorage();

export const imageUpload = multer({
  storage: memoryStorage,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_MIME_TO_EXT[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP images are allowed.'));
    }
  },
});

export const pdfUpload = multer({
  storage: memoryStorage,
  limits: {
    fileSize: config.maxCvSizeBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === PDF_MIME) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed for CV uploads.'));
    }
  },
});

function hasValidImageSignature(buffer: Buffer, mime: string): boolean {
  if (buffer.length < 12) return false;
  if (mime === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mime === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function hasValidPdfSignature(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

export function saveValidatedImage(file: Express.Multer.File): { url: string; filename: string } {
  const ext = IMAGE_MIME_TO_EXT[file.mimetype];
  if (!ext || !hasValidImageSignature(file.buffer, file.mimetype)) {
    throw new Error('Uploaded file failed image signature verification.');
  }
  const filename = `img-${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(config.uploadsDir, filename);
  if (!targetPath.startsWith(config.uploadsDir + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(targetPath, file.buffer);
  return { url: `/uploads/${filename}`, filename };
}

export function saveValidatedPrivateCv(
  file: Express.Multer.File,
  lang: Lang
): {
  storedFilename: string;
  originalFilename: string;
  sizeBytes: number;
} {
  if (file.size > config.maxCvSizeBytes) {
    throw new Error(`CV PDF exceeds the ${config.maxCvSizeMb} MB limit.`);
  }
  if (file.mimetype !== PDF_MIME || !hasValidPdfSignature(file.buffer)) {
    throw new Error('Uploaded file is not a valid PDF (signature check failed).');
  }
  fs.mkdirSync(config.cvStorageDir, { recursive: true });
  const storedFilename = `cv-${lang}-${crypto.randomUUID()}.pdf`;
  const targetPath = path.resolve(config.cvStorageDir, storedFilename);
  if (!targetPath.startsWith(config.cvStorageDir + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  fs.writeFileSync(targetPath, file.buffer);

  const safeOriginal = path
    .basename(file.originalname || `cv-${lang}.pdf`)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);

  return {
    storedFilename,
    originalFilename: safeOriginal.toLowerCase().endsWith('.pdf')
      ? safeOriginal
      : `${safeOriginal}.pdf`,
    sizeBytes: file.buffer.length,
  };
}

export function resolvePrivateCvPath(storedFilename: string): string | null {
  if (!storedFilename) return null;
  const base = path.basename(storedFilename);
  if (base !== storedFilename) return null;
  const resolved = path.resolve(config.cvStorageDir, base);
  if (!resolved.startsWith(config.cvStorageDir + path.sep)) return null;
  return fs.existsSync(resolved) ? resolved : null;
}

export function removePrivateCvIfExists(storedFilename: string): void {
  const resolved = resolvePrivateCvPath(storedFilename);
  if (!resolved) return;
  try {
    fs.unlinkSync(resolved);
  } catch {
    // Ignore cleanup errors
  }
}

export function removeUploadIfExists(urlPath: string): void {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return;
  const base = path.basename(urlPath);
  const resolved = path.resolve(config.uploadsDir, base);
  if (!resolved.startsWith(config.uploadsDir + path.sep)) return;
  if (fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup errors
    }
  }
}
