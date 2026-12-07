/**
 * Collage layouts for 1–4 question images.
 *
 * Every layout is a CSS grid inside a box with a fixed aspect ratio. Cells
 * are sized so that a landscape photo gets a roughly 3:2 cell and a portrait
 * photo a roughly 3:4 cell; photos are then cropped around their centre
 * (object-fit: cover), so the middle of each photo always stays visible.
 */

export type Orientation = 'landscape' | 'portrait';

export interface ImageLayout {
  /** Width / height of the whole collage. */
  ratio: number;
  columns: string;
  rows: string;
  /** Grid placement per image, in image order. */
  cells: { column: string; row: string }[];
}

const LANDSCAPE = 3 / 2;
const PORTRAIT = 3 / 4;
/** Wider collages get too flat on phones, so rows are capped (cells crop a little more). */
const MAX_ROW_RATIO = 2.7;

/** Height / width above which a photo is treated as portrait; squares count as landscape. */
const PORTRAIT_THRESHOLD = 1.15;

export function orientationOf(width: number, height: number): Orientation {
  return width > 0 && height / width > PORTRAIT_THRESHOLD ? 'portrait' : 'landscape';
}

/** All images side by side at equal height; landscape cells are twice as wide as portrait ones. */
function rowLayout(orientations: Orientation[]): ImageLayout {
  const widths = orientations.map((o) => (o === 'landscape' ? LANDSCAPE : PORTRAIT));
  return {
    ratio: Math.min(widths.reduce((sum, w) => sum + w, 0), MAX_ROW_RATIO),
    columns: orientations.map((o) => (o === 'landscape' ? '2fr' : '1fr')).join(' '),
    rows: '1fr',
    cells: orientations.map((_, i) => ({ column: `${i + 1}`, row: '1' })),
  };
}

/**
 * One or more full-height "tall" images in their own columns, with the
 * remaining images stacked in a single column beside them.
 */
function tallAndStackLayout(
  orientations: Orientation[],
  tall: Orientation,
  options: { ratio: number; tallColumn: string; stackColumn: string },
): ImageLayout {
  const tallCount = orientations.filter((o) => o === tall).length;
  const stackCount = orientations.length - tallCount;
  // The stack goes on the side where its first image appears in the sequence.
  const stackFirst = orientations[0] !== tall;
  const stackColumnIndex = stackFirst ? 1 : tallCount + 1;

  let nextTall = stackFirst ? 2 : 1;
  let nextStackRow = 1;
  const cells = orientations.map((o) =>
    o === tall
      ? { column: `${nextTall++}`, row: `1 / span ${stackCount}` }
      : { column: `${stackColumnIndex}`, row: `${nextStackRow++}` },
  );

  const tallColumns = Array(tallCount).fill(options.tallColumn);
  return {
    ratio: options.ratio,
    columns: (stackFirst ? [options.stackColumn, ...tallColumns] : [...tallColumns, options.stackColumn]).join(' '),
    rows: `repeat(${stackCount}, 1fr)`,
    cells,
  };
}

export function pickImageLayout(orientations: Orientation[]): ImageLayout {
  const count = orientations.length;
  const portraits = orientations.filter((o) => o === 'portrait').length;

  if (count <= 2) {
    return rowLayout(orientations);
  }

  if (count === 3) {
    if (portraits === 0) {
      // Large first image with the other two stacked beside it.
      return {
        ratio: 9 / 4,
        columns: '2fr 1fr',
        rows: '1fr 1fr',
        cells: [
          { column: '1', row: '1 / span 2' },
          { column: '2', row: '1' },
          { column: '2', row: '2' },
        ],
      };
    }
    if (portraits === 1) {
      // Full-height portrait next to two stacked landscapes.
      return tallAndStackLayout(orientations, 'portrait', { ratio: 3 / 2, tallColumn: '1fr', stackColumn: '1fr' });
    }
    return rowLayout(orientations);
  }

  // Four images
  if (portraits === 0) {
    return {
      ratio: 3 / 2,
      columns: '1fr 1fr',
      rows: '1fr 1fr',
      cells: [
        { column: '1', row: '1' },
        { column: '2', row: '1' },
        { column: '1', row: '2' },
        { column: '2', row: '2' },
      ],
    };
  }
  if (portraits === 1) {
    // Full-height portrait next to three stacked landscapes.
    return tallAndStackLayout(orientations, 'portrait', { ratio: 5 / 4, tallColumn: '3fr', stackColumn: '2fr' });
  }
  if (portraits === 2) {
    // Two stacked landscapes next to two full-height portraits.
    return tallAndStackLayout(orientations, 'portrait', { ratio: 9 / 4, tallColumn: '1fr', stackColumn: '1fr' });
  }
  if (portraits === 3) {
    // Wide landscape banner above (or below) a row of three portraits.
    const landscapeIndex = orientations.indexOf('landscape');
    const bannerOnTop = landscapeIndex < 2;
    let nextColumn = 1;
    return {
      ratio: 9 / 8,
      columns: '1fr 1fr 1fr',
      rows: '1fr 1fr',
      cells: orientations.map((o) =>
        o === 'landscape'
          ? { column: '1 / span 3', row: bannerOnTop ? '1' : '2' }
          : { column: `${nextColumn++}`, row: bannerOnTop ? '2' : '1' },
      ),
    };
  }
  return rowLayout(orientations);
}
