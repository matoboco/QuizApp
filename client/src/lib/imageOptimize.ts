/**
 * Shrinks a photo in the browser before it is uploaded, so that players do
 * not have to download multi-megabyte originals during a game.
 *
 * The image is scaled down to fit MAX_DIMENSION and re-encoded as WebP (or
 * JPEG where the browser cannot encode WebP). Anything that cannot be
 * processed, and anything that would not get smaller, is returned unchanged.
 *
 * HEIC/HEIF photos (the iPhone camera format) are the exception: browsers
 * cannot display them and the server does not accept them, so they are always
 * converted, and a failed conversion is an error.
 */

/** Enough for a full-screen collage on a projector. */
const MAX_DIMENSION = 1600;
const QUALITY = 0.82;
/** Small files are not worth the quality loss of re-encoding. */
const SKIP_BELOW_BYTES = 150 * 1024;

function isGif(bytes: Uint8Array): boolean {
  return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
}

const HEIC_BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs'];
const HEIF_CONTAINER_BRANDS = ['mif1', 'msf1'];

/** Recognises HEIC/HEIF by the brands in the file's leading `ftyp` box. */
function isHeicHeader(bytes: Uint8Array): boolean {
  const text = (from: number) => String.fromCharCode(...bytes.subarray(from, from + 4));
  if (bytes.length < 12 || text(4) !== 'ftyp') return false;
  const boxSize = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const end = Math.min(bytes.length, Math.max(boxSize, 16));
  const major = text(8);
  if (HEIC_BRANDS.includes(major)) return true;
  // Generic HEIF container: HEIC only if a compatible brand says so (it may also be AVIF).
  if (!HEIF_CONTAINER_BRANDS.includes(major)) return false;
  for (let offset = 16; offset + 4 <= end; offset += 4) {
    if (HEIC_BRANDS.includes(text(offset))) return true;
  }
  return false;
}

export async function isHeic(file: Blob): Promise<boolean> {
  return isHeicHeader(new Uint8Array(await file.slice(0, 64).arrayBuffer()));
}

/** True for files that look like HEIC/HEIF by MIME type or file name (the type is often empty). */
export function looksLikeHeic(file: { type?: string; name?: string }): boolean {
  return /^image\/hei[cf]/i.test(file.type ?? '') || /\.hei[cf]$/i.test(file.name ?? '');
}

/** Decodes HEIC: natively where the browser can (Safari), otherwise with a lazily loaded decoder. */
async function decodeHeic(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Not supported natively; fall through to the bundled decoder.
  }
  const { heicTo } = await import('heic-to');
  // The decoder applies the photo's rotation itself.
  return heicTo({ blob: file, type: 'bitmap' });
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

export async function optimizeImage(file: Blob): Promise<Blob> {
  const heic = await isHeic(file).catch(() => false);
  try {
    if (!heic) {
      if (file.size < SKIP_BELOW_BYTES) return file;
      // Re-encoding a GIF would drop its animation.
      if (isGif(new Uint8Array(await file.slice(0, 3).arrayBuffer()))) return file;
    }

    // `from-image` applies the EXIF rotation that phone photos rely on.
    const bitmap = heic
      ? await decodeHeic(file)
      : await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available');
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    let result = await encode(canvas, 'image/webp');
    if (!result || result.type !== 'image/webp') {
      // No WebP encoder (Safari): use JPEG, on white because JPEG has no transparency.
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      result = await encode(canvas, 'image/jpeg');
    }

    if (heic) {
      if (!result) throw new Error('Encoding failed');
      return result;
    }
    return result && result.size < file.size ? result : file;
  } catch {
    if (heic) throw new Error('Could not convert the HEIC photo; convert it to JPEG and try again');
    return file;
  }
}
