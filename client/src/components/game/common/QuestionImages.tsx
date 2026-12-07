import { useEffect, useState, type CSSProperties } from 'react';
import { cn, resolveImageUrl } from '@/lib/utils';
import { orientationOf, pickImageLayout, type Orientation } from '@/lib/imageLayout';

interface QuestionImagesProps {
  urls: string[];
  /** Largest height the collage may take, as a CSS length (e.g. `36vh`, `12rem`). */
  maxHeight: string;
  className?: string;
}

interface LoadedSet {
  urls: string[];
  orientations: Orientation[];
}

// Orientation of every image seen so far (also keeps it in the browser cache).
const orientationCache = new Map<string, Promise<Orientation>>();

function loadOrientation(url: string): Promise<Orientation> {
  let pending = orientationCache.get(url);
  if (!pending) {
    pending = new Promise<Orientation>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(orientationOf(img.naturalWidth, img.naturalHeight));
      // A broken image still gets a (landscape) cell so the layout stays stable.
      img.onerror = () => resolve('landscape');
      img.src = resolveImageUrl(url);
    });
    orientationCache.set(url, pending);
  }
  return pending;
}

/** Starts downloading images that will be needed soon (e.g. the next question's). */
export function preloadImages(urls: string[]): void {
  urls.forEach((url) => void loadOrientation(url));
}

/**
 * Loads the images to learn whether each one is portrait or landscape.
 * Returns the most recent set that has finished loading, which may lag
 * behind `urls` while newly added images are still downloading.
 */
function useLoadedImages(urls: string[]): LoadedSet | null {
  const key = urls.join('\n');
  const [loaded, setLoaded] = useState<LoadedSet | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(urls.map(loadOrientation)).then((orientations) => {
      if (!cancelled) setLoaded({ urls, orientations });
    });
    return () => {
      cancelled = true;
    };
    // `key` captures the content of `urls`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!loaded) return null;
  if (loaded.urls.join('\n') === key) return loaded;
  // Images were appended (a hint was revealed): keep showing the earlier
  // ones until the new ones are ready, then switch layout in one step.
  const isPrefix = loaded.urls.length < urls.length && loaded.urls.every((url, i) => url === urls[i]);
  return isPrefix ? loaded : null;
}

/**
 * Shows a question's images (up to four) as a collage whose layout depends on
 * how many there are and whether they are portrait or landscape. Images are
 * cropped around their centre to fill their cell. Until the orientations are
 * known, a placeholder of the same height is shown to avoid layout jumps.
 */
export default function QuestionImages({ urls, maxHeight, className }: QuestionImagesProps) {
  const loaded = useLoadedImages(urls);
  if (urls.length === 0) return null;

  const shownUrls = loaded?.urls ?? urls;
  const layout = pickImageLayout(loaded?.orientations ?? urls.map(() => 'landscape'));
  const boxStyle: CSSProperties = {
    // As tall as allowed, unless the available width is the tighter limit.
    width: `min(100%, calc(${maxHeight} * ${layout.ratio}))`,
    aspectRatio: `${layout.ratio}`,
    gridTemplateColumns: layout.columns,
    gridTemplateRows: layout.rows,
  };
  const showNumbers = shownUrls.length > 1;

  return (
    <div className={cn('flex justify-center', className)}>
      <div className="grid gap-1.5 md:gap-2" style={boxStyle}>
        {shownUrls.map((url, i) => (
          <div
            key={`${url}-${i}`}
            className={cn(
              'relative min-w-0 min-h-0 overflow-hidden rounded-lg md:rounded-xl bg-black/20 shadow-lg ring-1 ring-white/20',
              !loaded && 'animate-skeleton-pulse',
            )}
            style={{ gridColumn: layout.cells[i].column, gridRow: layout.cells[i].row }}
          >
            {loaded && (
              <img
                src={resolveImageUrl(url)}
                alt={`Question image ${i + 1}`}
                className="absolute inset-0 h-full w-full object-cover object-center animate-fade-in"
              />
            )}
            {showNumbers && (
              <span className="absolute left-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-black/60 px-1 text-xs font-bold text-white">
                {i + 1}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
