// Several graphs beside and below each other, in rows about as wide as the view is for their height.

import { largestOf, sumOf } from "./form.js";

/** Between two of them */
const APART = 40;

interface Box {
  readonly width: number;
  readonly height: number;
}

/** Where the left upper corner of each box goes, down the page. The highest has a row of its own */
export function pack(
  boxes: readonly Box[],
  shape: number,
): { x: number; y: number }[] {
  const area = sumOf(
    boxes.map(({ width, height }) => (width + APART) * (height + APART)),
  );
  const widest = largestOf(
    boxes.map(({ width }) => width),
    Math.sqrt(area * shape),
  );
  const corners = boxes.map(() => ({ x: 0, y: 0 }));
  let [x, y, high] = [0, 0, 0];
  boxes
    .map((box, index) => ({ ...box, index }))
    .sort((a, b) => b.height - a.height)
    .forEach(({ width, height, index }, number) => {
      if (number === 1 || x + width > widest) {
        y += high + APART;
        [x, high] = [0, 0];
      }
      corners[index] = { x, y };
      x += width + APART;
      high = Math.max(high, height);
    });
  return corners;
}
