import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { quizRepository } from '../db/repositories';

/** Path (without base path) under which uploaded images are served. */
export const UPLOADS_URL_PREFIX = '/api/uploads/';

export const UPLOAD_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

const UPLOAD_URL_RE = /^\/api\/uploads\/([0-9a-f]{32})$/;

/** Returns the upload id if `url` references an uploaded image, otherwise null. */
export function uploadIdFromUrl(url: string | undefined | null): string | null {
  return url ? (UPLOAD_URL_RE.exec(url)?.[1] ?? null) : null;
}

async function deleteUploadFiles(id: string): Promise<void> {
  for (const ext of Object.keys(UPLOAD_MIME_BY_EXT)) {
    try {
      await fs.promises.unlink(path.join(config.uploadDir, `${id}.${ext}`));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
}

/**
 * Deletes the files behind the given image URLs unless a question still
 * references them (a duplicated quiz shares its images with the original).
 * External URLs are ignored. Never throws: a failed cleanup must not fail
 * the request that triggered it.
 */
export async function removeUnreferencedImages(
  urls: Array<string | undefined | null>,
): Promise<void> {
  try {
    const candidates = [...new Set(urls.filter((u): u is string => uploadIdFromUrl(u) !== null))];
    if (candidates.length === 0) return;

    const stillUsed = new Set(await quizRepository.findReferencedImageUrls(candidates));
    for (const url of candidates) {
      if (!stillUsed.has(url)) {
        await deleteUploadFiles(uploadIdFromUrl(url)!);
      }
    }
  } catch (err) {
    console.error('[uploads] Failed to clean up images:', (err as Error).message);
  }
}
