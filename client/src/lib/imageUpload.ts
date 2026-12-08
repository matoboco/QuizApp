import axios from 'axios';
import { uploadImageApi } from '@/api/quiz.api';
import { looksLikeHeic, optimizeImage } from '@/lib/imageOptimize';

// Limit for the original file; photos are shrunk before upload (the server accepts up to 5 MB).
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

/** `accept` value for image file inputs. HEIC is listed by extension too because its MIME type is often empty. */
export const IMAGE_FILE_ACCEPT = [...ACCEPTED_TYPES, 'image/heic', 'image/heif', '.heic', '.heif'].join(',');

/**
 * Checks, shrinks and uploads one picked image file. Returns the reference to
 * store in the quiz; throws an Error with a user-facing message otherwise.
 */
export async function uploadImageFile(file: File): Promise<string> {
  if (!ACCEPTED_TYPES.includes(file.type) && !looksLikeHeic(file)) {
    throw new Error('unsupported format (use PNG, JPEG, GIF, WebP or HEIC)');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('too large (max 25 MB)');
  }
  try {
    return await uploadImageApi(await optimizeImage(file));
  } catch (err) {
    const message = axios.isAxiosError(err) ? err.response?.data?.error : (err as Error)?.message;
    throw new Error(message || 'upload failed');
  }
}
