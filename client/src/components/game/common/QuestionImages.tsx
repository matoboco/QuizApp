import { useEffect, useState, type CSSProperties } from 'react';
import { cn, resolveImageUrl } from '@/lib/utils';
import { orientationOf, pickImageLayout, type Orientation } from '@/lib/imageLayout';

interface QuestionImagesProps {
  urls: string[];
  /** Largest height the collage may take, as a CSS length (e.g. `36vh`, `12rem`). */
  maxHeight: string;
  className?: string;
}

/** Loads the images to learn whether each one is portrait or landscape. */
function useOrientations(urls: string[]): Orientation[] | null {
  const key = urls.join('\n');
  const [result, setResult] = useState<{ key: string; orientations: Orientation[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      urls.map(
        (url) =>
          new Promise<Orientation>((resolve) => {
            const img = new Image();
            img.onload = () => resolve(orientationOf(img.naturalWidth, img.naturalHeight));
            // A broken image still gets a (landscape) cell so the layout stays stable.
            img.onerror = () => resolve('landscape');
            img.src = resolveImageUrl(url);
          }),
      ),
    ).then((orientations) => {
      if (!cancelled) setResult({ key, orientations });
    });
    return () => {
      cancelled = true;
    };
    // `key` captures the content of `urls`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return result?.key === key ? result.orientations : null;
}

/**
 * Shows a question's images (up to four) as a collage whose layout depends on
 * how many there are and whether they are portrait or landscape. Images are
 * cropped around their centre to fill their cell. Until the orientations are
 * known, a placeholder of the same height is shown to avoid layout jumps.
 */
export default function QuestionImages({ urls, maxHeight, className }: QuestionImagesProps) {
  const orientations = useOrientations(urls);
  if (urls.length === 0) return null;

  const layout = pickImageLayout(orientations ?? urls.map(() => 'landscape'));
  const boxStyle: CSSProperties = {
    // As tall as allowed, unless the available width is the tighter limit.
    width: `min(100%, calc(${maxHeight} * ${layout.ratio}))`,
    aspectRatio: `${layout.ratio}`,
    gridTemplateColumns: layout.columns,
    gridTemplateRows: layout.rows,
  };
  const showNumbers = urls.length > 1;

  return (
    <div className={cn('flex justify-center', className)}>
      <div className="grid gap-1.5 md:gap-2" style={boxStyle}>
        {urls.map((url, i) => (
          <div
            key={`${url}-${i}`}
            className={cn(
              'relative min-w-0 min-h-0 overflow-hidden rounded-lg md:rounded-xl bg-black/20 shadow-lg ring-1 ring-white/20',
              !orientations && 'animate-skeleton-pulse',
            )}
            style={{ gridColumn: layout.cells[i].column, gridRow: layout.cells[i].row }}
          >
            {orientations && (
              <img
                src={resolveImageUrl(url)}
                alt={`Question image ${i + 1}`}
                className="absolute inset-0 h-full w-full object-cover object-center"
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
