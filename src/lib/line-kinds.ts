// The kinds of an edge's line, for the drawing and for the samples of the legend.
import type { LineKind } from "./types.ts";

/** Of the width of a line, in pixels: longer dashes than those of such a line leave a short one without a gap */
export const COUNTED = 4;

/** In widths of the line. The gaps between dots are wider than they are, or thin ones run into a line */
export const KINDS: Record<
  LineKind,
  { readonly dash: number; readonly gap: number }
> = {
  solid: { dash: 0, gap: 0 },
  dashed: { dash: 4, gap: 3 },
  dotted: { dash: 1, gap: 2 },
};
