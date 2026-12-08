import type { Quiz } from '@shared/types/quiz';
import { deleteUploadedImageApi, uploadImageApi } from '@/api/quiz.api';
import { resolveImageUrl } from '@/lib/utils';
import { optimizeImage } from '@/lib/imageOptimize';
import { createZip, readZipEntries, type ZipEntry, type ZipInputFile } from '@/lib/zip';
import {
  downloadBlob,
  parseQuizTxt,
  sanitizeFilename,
  serializeQuizTxt,
  type ParsedQuiz,
  type ParseError,
} from '@/lib/quizTxt';

// Limit for the file in the archive; photos are shrunk before upload (the server accepts up to 5 MB).
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
// HEIC/HEIF photos are converted to WebP/JPEG before upload.
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif'];
const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};
const UPLOAD_CONCURRENCY = 3;
const UPLOADS_PREFIX = '/api/uploads/';

export type ImportQuizResult =
  | { ok: true; data: ParsedQuiz; uploadedImages: string[] }
  | { ok: false; errors: ParseError[] };

export interface ImportProgress {
  uploaded: number;
  total: number;
}

// ── Import ─────────────────────────────────────────────────────────────

/** Resolves an `image:` path against the folder of the quiz text file. */
function resolveArchivePath(baseDir: string, relative: string): string | null {
  const cleaned = relative.replace(/\\/g, '/');
  if (cleaned.startsWith('/') || /^[a-z]:/i.test(cleaned)) return null;
  const segments: string[] = [];
  for (const segment of cleaned.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') return null;
    segments.push(segment);
  }
  if (segments.length === 0) return null;
  return baseDir + segments.join('/');
}

function isJunkEntry(name: string): boolean {
  // macOS adds resource-fork copies and dotfiles when compressing a folder.
  return name.startsWith('__MACOSX/') || name.split('/').some((part) => part.startsWith('.'));
}

async function uploadWithRetry(blob: Blob): Promise<string> {
  try {
    return await uploadImageApi(blob);
  } catch (err: any) {
    // Retry once on network errors and server failures, not on rejections (4xx).
    const status = err?.response?.status;
    if (status && status < 500) throw err;
    return uploadImageApi(blob);
  }
}

/** Best-effort removal of images uploaded for an import that did not complete. */
export async function discardUploadedImages(urls: string[]): Promise<void> {
  await Promise.allSettled(urls.map((url) => deleteUploadedImageApi(url)));
}

async function importZip(
  file: File,
  onProgress?: (progress: ImportProgress) => void,
): Promise<ImportQuizResult> {
  const entries = (await readZipEntries(file)).filter(
    (e) => !e.isDirectory && !isJunkEntry(e.name),
  );

  const textFiles = entries.filter((e) => e.name.toLowerCase().endsWith('.txt'));
  if (textFiles.length !== 1) {
    const message =
      textFiles.length === 0
        ? 'The archive does not contain a quiz text file (.txt)'
        : `The archive must contain exactly one .txt file, found ${textFiles.length}: ${textFiles
            .map((e) => e.name)
            .join(', ')}`;
    return { ok: false, errors: [{ line: 1, message }] };
  }

  const textFile = textFiles[0];
  const parsed = parseQuizTxt(await (await textFile.blob()).text());
  if (!parsed.ok) return parsed;

  const baseDir = textFile.name.slice(0, textFile.name.lastIndexOf('/') + 1);
  const byName = new Map(entries.map((e) => [e.name, e]));
  const byLowerName = new Map(entries.map((e) => [e.name.toLowerCase(), e]));

  // Match every image line to an archive entry before uploading anything.
  const errors: ParseError[] = [];
  const wanted = new Map<ZipEntry, { questionIndex: number; imageIndex: number; hint: boolean; answerIndex?: number }[]>();
  for (const ref of parsed.data.localImages) {
    const path = resolveArchivePath(baseDir, ref.path);
    const entry = path ? (byName.get(path) ?? byLowerName.get(path.toLowerCase())) : undefined;
    const extension = ref.path.split('.').pop()?.toLowerCase() ?? '';

    if (!path) {
      errors.push({ line: ref.line, message: `Invalid image path: "${ref.path}" (must be relative to the quiz text file)` });
    } else if (!entry) {
      errors.push({ line: ref.line, message: `Image "${ref.path}" was not found in the archive` });
    } else if (!IMAGE_EXTENSIONS.includes(extension)) {
      errors.push({ line: ref.line, message: `Image "${ref.path}" has an unsupported format (use PNG, JPEG, GIF, WebP or HEIC)` });
    } else if (entry.size > MAX_IMAGE_BYTES) {
      errors.push({ line: ref.line, message: `Image "${ref.path}" is too large (max 25 MB)` });
    } else {
      wanted.set(entry, [...(wanted.get(entry) ?? []), ref]);
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  // Upload image by image so that no single request grows with the archive.
  const queue = [...wanted.entries()];
  const uploadedImages: string[] = [];
  const total = queue.length;
  let uploaded = 0;
  onProgress?.({ uploaded, total });

  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [entry, targets] = job;
      let url: string;
      try {
        url = await uploadWithRetry(await optimizeImage(await entry.blob()));
      } catch (err: any) {
        const reason = err?.response?.data?.error || err?.message || 'upload failed';
        throw new Error(`Could not upload image "${entry.name}": ${reason}`);
      }
      uploadedImages.push(url);
      for (const { questionIndex, imageIndex, hint, answerIndex } of targets) {
        const question = parsed.data.questions[questionIndex];
        if (answerIndex !== undefined) {
          question.answers[answerIndex].imageUrl = url;
        } else {
          (hint ? question.hintImageUrls! : question.imageUrls!)[imageIndex] = url;
        }
      }
      onProgress?.({ uploaded: ++uploaded, total });
    }
  };

  const results = await Promise.allSettled(
    Array.from({ length: Math.min(UPLOAD_CONCURRENCY, queue.length) }, worker),
  );
  const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failure) {
    await discardUploadedImages(uploadedImages);
    throw failure.reason;
  }

  return { ok: true, data: { ...parsed.data, localImages: [] }, uploadedImages };
}

/**
 * Reads a quiz from a `.quiz.txt` file or from a `.zip` holding the text file
 * and the images it references. Images from the archive are uploaded one by
 * one; the returned questions already point at the uploaded copies.
 */
export async function importQuizFile(
  file: File,
  onProgress?: (progress: ImportProgress) => void,
): Promise<ImportQuizResult> {
  if (file.name.toLowerCase().endsWith('.zip')) {
    return importZip(file, onProgress);
  }

  const parsed = parseQuizTxt(await file.text());
  if (!parsed.ok) return parsed;

  if (parsed.data.localImages.length > 0) {
    return {
      ok: false,
      errors: parsed.data.localImages.map((ref) => ({
        line: ref.line,
        message: `Image "${ref.path}" is a file: import a .zip that contains this text file together with its images`,
      })),
    };
  }
  return { ok: true, data: parsed.data, uploadedImages: [] };
}

// ── Export ─────────────────────────────────────────────────────────────

/**
 * Downloads the quiz as `.quiz.txt`, or as a `.zip` with an `images/` folder
 * when it uses uploaded images. Returns how many images could not be fetched
 * and were therefore left out.
 */
export async function exportQuiz(quiz: Quiz): Promise<{ missingImages: number }> {
  const baseName = sanitizeFilename(quiz.title);
  const sorted = [...quiz.questions].sort((a, b) => a.orderIndex - b.orderIndex);

  const imagePaths = new Map<string, string | null>();
  const files: ZipInputFile[] = [];
  let missingImages = 0;

  for (const [index, question] of sorted.entries()) {
    const number = String(index + 1).padStart(2, '0');
    const images = [
      ...(question.imageUrls ?? []).map((url, i) => ({ url, name: `q${number}${i === 0 ? '' : `-${i + 1}`}` })),
      ...(question.hintImageUrls ?? []).map((url, i) => ({ url, name: `q${number}-hint${i === 0 ? '' : `-${i + 1}`}` })),
      ...[...question.answers]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .flatMap((answer, i) => (answer.imageUrl ? [{ url: answer.imageUrl, name: `q${number}-answer-${i + 1}` }] : [])),
    ];
    for (const { url, name } of images) {
      if (!url.startsWith(UPLOADS_PREFIX) || imagePaths.has(url)) continue;

      const response = await fetch(resolveImageUrl(url)).catch(() => null);
      const data = response?.ok ? await response.blob() : null;
      const extension = data ? EXT_BY_MIME[data.type] : undefined;
      if (!data || !extension) {
        imagePaths.set(url, null);
        missingImages++;
        continue;
      }
      const path = `images/${name}.${extension}`;
      imagePaths.set(url, path);
      files.push({ name: path, data });
    }
  }

  const text = new Blob([serializeQuizTxt(quiz, imagePaths)], { type: 'text/plain;charset=utf-8' });
  if (files.length === 0) {
    downloadBlob(`${baseName}.quiz.txt`, text);
  } else {
    const archive = await createZip([{ name: `${baseName}.quiz.txt`, data: text }, ...files]);
    downloadBlob(`${baseName}.quiz.zip`, archive);
  }
  return { missingImages };
}
