/** Where something of this size begins that opens at a point, along a side: after it, or else before it, or as it fits */
export function placeIn(at: number, size: number, side: number): number {
  const from = Math.min(Math.max(at, 0), side);
  if (from + size <= side) return from;
  return from - size >= 0 ? from - size : Math.max(0, side - size);
}
