// The two strokes across the line of a kind that does not hold, in the drawing and in the legend.

/** As wide as each is drawn, in pixels */
export const INK = 2.3;
// Of their middles from the middle of the two
const APART = 3.5;

/**
 * How far they reach to each side of the middle of a line of this width, in pixels. `size`: the share of their size that
 * they are drawn at
 */
export const reachOfStrokes = (width: number, size = 1): number =>
  Math.max(7 * size, width / 2 + 4 * size);

/** How far they take the line to each side of the middle of the two */
export const halfOfStrokes = (reach: number, size = 1): number =>
  (APART + INK / 2) * size + reach / 2;

/** Each from one end to the other: how far along the line from the middle of the two, and how far across it */
export const strokesAt = (reach: number, size = 1) =>
  [-APART, APART].map(
    (middle) =>
      [
        { along: middle * size - reach / 2, across: reach },
        { along: middle * size + reach / 2, across: -reach },
      ] as const,
  );
