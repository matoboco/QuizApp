import { useEffect, useState, type CSSProperties } from 'react';
import { resolveImageUrl } from '@/lib/utils';

/**
 * Layout of picture answers. Unlike question images, an answer picture must
 * stay whole (a cropped face or object could make the answer unreadable), so
 * the tiles take the shape of the pictures instead of cropping them:
 * all tiles of a question share one aspect ratio, the average of its pictures.
 * Pictures of the same shape then fill their tiles exactly; in a mixed set
 * each one is fitted inside its tile.
 */

/** Tiles are never more extreme than these, however odd the pictures are. */
const MIN_ASPECT = 0.6; // tall portrait
const MAX_ASPECT = 1.8; // wide landscape
/** Shape used until the pictures have loaded. */
const DEFAULT_ASPECT = 1.5;

const aspectCache = new Map<string, Promise<number>>();

function loadAspect(url: string): Promise<number> {
  let pending = aspectCache.get(url);
  if (!pending) {
    pending = new Promise<number>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : DEFAULT_ASPECT);
      img.onerror = () => resolve(DEFAULT_ASPECT);
      img.src = resolveImageUrl(url);
    });
    aspectCache.set(url, pending);
  }
  return pending;
}

export function commonAspect(aspects: number[]): number {
  if (aspects.length === 0) return DEFAULT_ASPECT;
  // Geometric mean: a 3:4 and a 4:3 picture meet at a square
  const mean = Math.exp(aspects.reduce((sum, a) => sum + Math.log(a), 0) / aspects.length);
  return Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, mean));
}

/** The shared width/height ratio for the tiles of these answer pictures. */
export function useAnswerImageAspect(urls: Array<string | undefined>): number {
  const present = urls.filter((url): url is string => !!url);
  const key = present.join('\n');
  const [state, setState] = useState<{ key: string; aspect: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(present.map(loadAspect)).then((aspects) => {
      if (!cancelled) setState({ key, aspect: commonAspect(aspects) });
    });
    return () => {
      cancelled = true;
    };
    // `key` captures the content of `urls`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state?.key === key ? state.aspect : DEFAULT_ASPECT;
}

/**
 * Style of one tile in a wrapping, centred flex row with `columns` tiles per
 * row: as wide as its column allows, but never taller than `maxHeight`
 * (a CSS length), keeping the shared aspect ratio either way.
 */
export function answerTileStyle(aspect: number, columns: number, maxHeight: string, gapRem = 0.75): CSSProperties {
  const columnWidth = `(100% - ${(columns - 1) * gapRem}rem) / ${columns}`;
  return {
    width: `min(calc(${columnWidth}), calc(${maxHeight} * ${aspect.toFixed(4)}))`,
    aspectRatio: aspect.toFixed(4),
  };
}
