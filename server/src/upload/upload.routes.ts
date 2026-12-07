import { Router, Request, Response, NextFunction, raw } from 'express';
import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { ApiResponse } from '@shared/types';
import { config } from '../config';
import { authenticate, requireHost } from '../middleware/auth.middleware';
import { BadRequestError, NotFoundError, AppError } from '../utils/errors';
import { UPLOADS_URL_PREFIX, UPLOAD_MIME_BY_EXT, removeUnreferencedImages } from './upload.service';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Detects the image type from the file signature; the client's Content-Type is not trusted. */
function detectImageExt(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  const head = buf.subarray(0, 6).toString('latin1');
  if (head === 'GIF87a' || head === 'GIF89a') return 'gif';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

const uploadRouter = Router();

// Upload: raw image bytes in the request body (hosts only).
uploadRouter.post(
  '/',
  authenticate,
  requireHost,
  raw({ type: () => true, limit: MAX_UPLOAD_BYTES }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        throw new BadRequestError('No image data received');
      }
      const ext = detectImageExt(body);
      if (!ext) {
        throw new BadRequestError('Unsupported image format. Use PNG, JPEG, GIF or WebP.');
      }

      await fs.promises.mkdir(config.uploadDir, { recursive: true });
      const id = randomBytes(16).toString('hex');
      await fs.promises.writeFile(path.join(config.uploadDir, `${id}.${ext}`), body);

      const response: ApiResponse<{ url: string }> = {
        success: true,
        data: { url: `${UPLOADS_URL_PREFIX}${id}` },
      };
      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  },
  // Translate body-parser's size error into a readable message.
  (err: Error & { type?: string }, _req: Request, _res: Response, next: NextFunction) => {
    if (err.type === 'entity.too.large') {
      next(new AppError(413, `Image is too large (max ${MAX_UPLOAD_BYTES / 1024 / 1024} MB)`));
      return;
    }
    next(err);
  },
);

// Serve: public, because players and displays are not authenticated.
// The URL has no file extension so that reverse proxies with static-asset
// rules (e.g. nginx `location ~* \.(png|jpg)$`) still forward it to the API.
uploadRouter.get('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    if (!/^[0-9a-f]{32}$/.test(id)) {
      throw new NotFoundError('Image not found');
    }
    for (const [ext, mime] of Object.entries(UPLOAD_MIME_BY_EXT)) {
      const filePath = path.resolve(config.uploadDir, `${id}.${ext}`);
      try {
        await fs.promises.access(filePath);
      } catch {
        continue;
      }
      // Streamed from disk (not buffered in memory): many players fetch the
      // same image at the same moment. Files never change, so cache forever.
      res.sendFile(
        filePath,
        {
          maxAge: '1y',
          immutable: true,
          headers: { 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff' },
        },
        (err) => {
          if (err && !res.headersSent) next(err);
        },
      );
      return;
    }
    throw new NotFoundError('Image not found');
  } catch (err) {
    next(err);
  }
});

// Delete an uploaded image that no question uses (e.g. after a failed import).
// Images that are still referenced by a question are left untouched.
uploadRouter.delete(
  '/:id',
  authenticate,
  requireHost,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await removeUnreferencedImages([`${UPLOADS_URL_PREFIX}${req.params.id}`]);
      const response: ApiResponse = { success: true };
      res.json(response);
    } catch (err) {
      next(err);
    }
  },
);

export { uploadRouter };
