import type { NodeShape, NodeStyle } from "./types.ts";

interface Outline {
  /** An SVG path around 0,0, as the drawing library draws the shape */
  readonly path: string;
  /** How far the sides are from the middle, across and up */
  readonly sides: readonly [number, number];
}

// The size of the samples' nodes
const SIZE = 10;

const OUTLINES: Readonly<Record<NodeShape, Outline>> = {
  circle: {
    path: "M-10 0A10 10 0 0 1 10 0A10 10 0 0 1-10 0Z",
    sides: [10, 10],
  },
  square: { path: "M-9-9H9V9H-9Z", sides: [9, 9] },
  diamond: { path: "M0-10L10 0L0 10L-10 0Z", sides: [7.07, 7.07] },
  triangle: { path: "M0-10L8.66 5H-8.66Z", sides: [5, 5] },
  octagon: {
    path: "M-3.83-9.24H3.83L9.24-3.83V3.83L3.83 9.24H-3.83L-9.24 3.83V-3.83Z",
    sides: [9.24, 9.24],
  },
  rectangle: {
    path: "M-8-6.67H8A2 2 0 0 1 10-4.67V4.67A2 2 0 0 1 8 6.67H-8A2 2 0 0 1-10 4.67V-4.67A2 2 0 0 1-8-6.67Z",
    sides: [10, 6.67],
  },
};

/** The outline of a node, and what makes of it the outline of its fill, within the border */
export function outlineOf({ shape, size, borderWidth }: NodeStyle): {
  path: string;
  within: string;
} {
  const { path, sides } = OUTLINES[shape];
  const border = (borderWidth * SIZE) / size;
  const [across, up] = sides.map((side) => Math.max(0, 1 - border / side));
  return { path, within: `scale(${across} ${up})` };
}
