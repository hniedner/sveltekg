// Which phases of the sizes of nodes the names look at from a zoom on, and where one asks for the closest.
import { expect, test } from "vitest";
import { dottedAt, shareAt } from "../legible.js";
import { lastIn, phasesFrom, phasesOf } from "./swell.js";

const WHOLE = 2;

// Neighbours so many pixels apart where the graph is whole, nodes of this radius: as the drawing has them at a zoom
const drawn = (apart: number, size: number) => (zoom: number) =>
  dottedAt(shareAt((apart * zoom) / WHOLE, size), size);

test.each([
  [400, 10],
  [40, 10],
  [5, 10],
  [0.5, 10],
  [0.001, 10],
])(
  "with neighbours %f px apart and nodes of %i px, the phases that are looked at from a zoom on all reach beyond it",
  (apart, size) => {
    const at = drawn(apart, size);
    const phases = phasesOf((ratio) => at(WHOLE / ratio), WHOLE, size);
    // Also from where one ends and the next begins
    for (const { from } of phases.filter(({ from }) => from > 0))
      expect(phasesFrom(phases, from).every(({ to }) => to > from)).toBe(true);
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
  expect(lastIn(phases, half, () => half / 4)).toBe(0);
  expect(lastIn([{ from: 1, to: 2, at: 1, by: 0 }], 2, within)).toBe(0);
  expect(lastIn([{ from: 1, to: 2, at: 1, by: 0 }], 0, () => 1)).toBe(0);
});

test("where nodes have a size only further away than asked, there is no such zoom", () => {
  const at = drawn(5, 10);
  const phases = phasesOf((ratio) => at(WHOLE / ratio), WHOLE, 10);
  // Nodes are smaller than 0.2 of their size only further away than where they are dots
  const than = 4.4;
  expect(at(than)).toBeGreaterThan(0.2);
  const small = lastIn(phases, than, ({ at: base, by }) => {
    if (by === 0) return base < 0.2 ? Infinity : 0;
    return (0.2 - base) / by;
  });
  expect(small).toBe(0);
});
