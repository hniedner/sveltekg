import type { Place } from "./place.ts";

/** How far something reaches from its place: to the left, to the right, up and down */
export type Reach = readonly [number, number, number, number];

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly low: number;
  readonly high: number;
}

export const boxAt = (x: number, y: number, [l, r, u, d]: Reach): Box => ({
  left: x - l,
  right: x + r,
  low: y - d,
  high: y + u,
});

/** By how much two boxes lie over each other along the axis where that is less; 0 where they do not */
export const overlap = (a: Box, b: Box): number =>
  Math.max(
    0,
    Math.min(
      Math.min(a.right, b.right) - Math.max(a.left, b.left),
      Math.min(a.high, b.high) - Math.max(a.low, b.low),
    ),
  );

/** On which side of the line from a to b a place lies, and 0 on it */
export const sideOf = (a: Place, b: Place, x: number, y: number): number =>
  (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);

const isBeside = (a: number, b: number, low: number, high: number): boolean =>
  Math.max(a, b) <= low || Math.min(a, b) >= high;

/** Whether the line between two places passes through a box */
export function passes(a: Place, b: Place, box: Box): boolean {
  const { left, right, low, high } = box;
  if (isBeside(a.x, b.x, left, right) || isBeside(a.y, b.y, low, high))
    return false;
  const corners = [
    sideOf(a, b, left, low),
    sideOf(a, b, left, high),
    sideOf(a, b, right, low),
    sideOf(a, b, right, high),
  ];
  return Math.min(...corners) < 0 && Math.max(...corners) > 0;
}

/** Whether two lines cross */
export const crosses = (a: Place, b: Place, c: Place, d: Place): boolean =>
  sideOf(a, b, c.x, c.y) * sideOf(a, b, d.x, d.y) < 0 &&
  sideOf(c, d, a.x, a.y) * sideOf(c, d, b.x, b.y) < 0;
