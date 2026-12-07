/**
 * Shrinks a photo in the browser before it is uploaded, so that players do
 * not have to download multi-megabyte originals during a game.
 *
 * The image is scaled down to fit MAX_DIMENSION and re-encoded as WebP (or
 * JPEG where the browser cannot encode WebP). Anything that cannot be
 * processed, and anything that would not get smaller, is returned unchanged.
 */

/** Enough for a full-screen collage on a projector. */
const MAX_DIMENSION = 1600;
const QUALITY = 0.82;
/** Small files are not worth the quality loss of re-encoding. */
const SKIP_BELOW_BYTES = 150 * 1024;

function isGif(bytes: Uint8Array): boolean {
  return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

export async function optimizeImage(file: Blob): Promise<Blob> {
  try {
    if (file.size < SKIP_BELOW_BYTES) return file;
    // Re-encoding a GIF would drop its animation.
    if (isGif(new Uint8Array(await file.slice(0, 3).arrayBuffer()))) return file;

    // `from-image` applies the EXIF rotation that phone photos rely on.
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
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

    return result && result.size < file.size ? result : file;
  } catch {
    return file;
  }
}
