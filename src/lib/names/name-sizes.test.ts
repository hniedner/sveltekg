// What names know of the sizes of nodes at each zoom is what the nodes are drawn at.
import { expect, test } from "vitest";
import { dottedAt, shareAt } from "../legible.js";
import { lastIn, phasesFrom, phasesOf, shareIn } from "./swell.js";

const WHOLE = 2;

// Neighbours so many pixels apart where the graph is whole, nodes of this radius: as the drawing has them at a zoom
const drawn = (apart: number, size: number) => (zoom: number) =>
  dottedAt(shareAt((apart * zoom) / WHOLE, size), size);

const ZOOMS = Array.from({ length: 80 }, (_, i) => 0.01 * 1.15 ** i);

test.each([
  [400, 10],
  [40, 10],
  [5, 10],
  [0.5, 10],
  [0.001, 10],
])(
  "with neighbours %f px apart and nodes of %i px, names are kept off nodes of the size that is drawn",
  (apart, size) => {
    const at = drawn(apart, size);
    const phases = phasesOf((ratio) => at(WHOLE / ratio), WHOLE, size);
    for (const zoom of ZOOMS)
      expect(shareIn(phases, zoom)).toBeCloseTo(at(zoom), 3);
    // Where one phase ends the next one begins
    for (const { from } of phases.filter(({ from }) => from > 0)) {
      expect(shareIn(phases, from)).toBeCloseTo(at(from), 3);
      expect(phasesFrom(phases, from).every(({ to }) => to > from)).toBe(true);
    }
  },
);

test("the closest zoom at which something is so is found in the phase that has it, and none closer than asked", () => {
  const at = drawn(5, 10);
  const phases = phasesOf((ratio) => at(WHOLE / ratio), WHOLE, 10);
  // So up to where nodes have half their size
  const half = lastIn(phases, 0, ({ at: base, by }) =>
    by > 0 ? (0.5 - base) / by : base <= 0.5 ? Infinity : 0,
  );
  expect(at(half)).toBeCloseTo(0.5);
  const within = () => Infinity;
  expect(lastIn(phases, 0, within)).toBe(Infinity);
  expect(lastIn(phases, half, () => half / 2)).toBe(0);
  expect(lastIn([{ from: 1, to: 2, at: 1, by: 0 }], 2, within)).toBe(0);
  expect(lastIn([{ from: 1, to: 2, at: 1, by: 0 }], 0, () => 1)).toBe(0);
});

test("where nodes have a size only further away than asked, there is no such zoom", () => {
  const at = drawn(5, 10);
  const phases = phasesOf((ratio) => at(WHOLE / ratio), WHOLE, 10);
  // Nodes are smaller than 0.2 of their size only further away than where they are dots of a quarter
  const than = 4.4;
  expect(at(than)).toBeCloseTo(0.25);
  const small = lastIn(phases, than, ({ at: base, by }) => {
    if (by === 0) return base < 0.2 ? Infinity : 0;
    return (0.2 - base) / by;
  });
  expect(small).toBe(0);
});
