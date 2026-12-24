import { expect, test } from "vitest";
import { DOT, dottedAt, shareAt } from "./legible.js";
import { phasesOf, shareIn } from "./names/swell.js";

const SIZE = 10;
// Of nodes whose nearest neighbours are so many pixels away, by which a layout says that they stand 1.6 times as far
const drawnAt = (nearest: number) =>
  dottedAt(shareAt(1.6 * nearest, SIZE), SIZE);

test.each([0.1, 1, 2.2, 5, 5.7, 5.9, 8, 20, 40])(
  "nodes %d pixels apart do not lie on each other",
  (nearest) => {
    expect(2 * SIZE * drawnAt(nearest)).toBeLessThan(nearest);
  },
);

test("a node is a dot of the least size wherever there is room for one", () => {
  const radii = [6, 7, 7.8].map((nearest) => SIZE * drawnAt(nearest));
  for (const radius of radii) expect(radius).toBeCloseTo(DOT);
  expect(SIZE * drawnAt(9)).toBeGreaterThan(DOT);
});

test.each([5, 10, 14])(
  "names reckon with nodes of the size that is drawn at every zoom, of radius %d",
  (size) => {
    const whole = 0.3;
    const share = (ratio: number) => dottedAt(shareAt(9 / ratio, size), size);
    const phases = phasesOf(share, whole, size);
    const ends = phases.map(({ from }) => from).filter((from) => from > 0);
    expect(ends.length).toBeGreaterThan(0);
    const zooms = ends.flatMap((end) =>
      [0.5, 0.999, 1, 1.001, 2].map((by) => by * end),
    );
    for (const zoom of [...zooms, 1e-3 * whole])
      expect(shareIn(phases, zoom)).toBeCloseTo(share(whole / zoom), 6);
  },
);
