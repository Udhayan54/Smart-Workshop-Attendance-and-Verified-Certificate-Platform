import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { env } from '../../config/env';
import { AppError } from '../errors/AppError';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export function ensureDir(dirPath: string): string {
  const resolved = path.resolve(dirPath);
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  return resolved;
}

export function resolveSafeFilePath(baseDir: string, fileName: string): string {
  const resolvedBase = ensureDir(baseDir);
  const safeBase = path.basename(fileName);
  const fullPath = path.resolve(resolvedBase, safeBase);
  if (!fullPath.startsWith(resolvedBase + path.sep)) {
    throw new AppError('Invalid file path', 400, 'INVALID_FILE_PATH');
  }
  return fullPath;
}

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, ensureDir(env.UPLOAD_DIR));
  },
  filename: (_req, file, cb) => {
    const ext = EXT_BY_MIME[file.mimetype] ?? '.bin';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

export const workshopImageUpload = multer({
  storage: imageStorage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(new AppError('Only JPEG, PNG, and WebP images are allowed', 400, 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});
