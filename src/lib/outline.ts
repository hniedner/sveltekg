import type { NodeShape, NodeStyle } from "./types.ts";

/** An SVG path around 0,0, as wide and high as these shares of the whole shape */
type Outline = (across: number, up: number) => string;

// Corners with y downwards, as in SVG
const polygon =
  (...corners: readonly (readonly [number, number])[]): Outline =>
  (across, up) =>
    `M${corners.map(([x, y]) => `${x * across} ${y * up}`).join("L")}Z`;

const circle: Outline = (across) => {
  const r = SIZE * across;
  return `M${-r} 0A${r} ${r} 0 0 1 ${r} 0A${r} ${r} 0 0 1 ${-r} 0Z`;
};

const rectangle: Outline = (across, up) => {
  const [x, y] = [10 * across, 6.67 * up];
  const c = 2 * Math.min(across, up);
  const turn = (toX: number, toY: number) => `A${c} ${c} 0 0 1 ${toX} ${toY}`;
  return [
    `M${c - x} ${-y}H${x - c}${turn(x, c - y)}V${y - c}${turn(x - c, y)}`,
    `H${c - x}${turn(-x, y - c)}V${c - y}${turn(c - x, -y)}Z`,
  ].join("");
};

// The size of the samples' nodes
const SIZE = 10;

// As the drawing library draws each shape, with how far its sides are from the middle, across and up
const OUTLINES: Readonly<
  Record<NodeShape, readonly [Outline, number, number]>
> = {
  circle: [circle, 10, 10],
  square: [polygon([-10, -10], [10, -10], [10, 10], [-10, 10]), 10, 10],
  diamond: [polygon([0, -10], [10, 0], [0, 10], [-10, 0]), 7.07, 7.07],
  triangle: [polygon([0, -10], [8.66, 5], [-8.66, 5]), 5, 5],
  octagon: [
    polygon(
      [-3.83, -9.24],
      [3.83, -9.24],
      [9.24, -3.83],
      [9.24, 3.83],
      [3.83, 9.24],
      [-3.83, 9.24],
      [-9.24, 3.83],
      [-9.24, -3.83],
    ),
    9.24,
    9.24,
  ],
  rectangle: [rectangle, 10, 6.67],
};

/** The paths of a node's sample, or of one that is so much smaller: the whole shape, and its border, to be filled by the even-odd rule */
export function outlineOf(
  {
    shape,
    size,
    borderWidth,
  }: Pick<NodeStyle, "shape" | "size" | "borderWidth">,
  share = 1,
): {
  whole: string;
  border: string;
} {
  const [outline, across, up] = OUTLINES[shape];
  const border = (borderWidth * SIZE) / size;
  const left = (side: number) => share * Math.max(0, 1 - border / side);
  const whole = outline(share, share);
  return { whole, border: whole + outline(left(across), left(up)) };
}
