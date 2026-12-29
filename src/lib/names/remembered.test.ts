// Where names are to stay in a view of another size, by where they stood in the sizes that it has had.
import { expect, test } from "vitest";
import type { Kept } from "./graph.ts";
import { placesFor, remember, type Memory } from "./remembered.js";

const places = (): ReadonlyMap<string, Kept> => new Map();
const size = (width: number, height: number) => ({ width, height });

// The view has these sizes one after the other, and the graph is fitted into each
function after(sizes: readonly (readonly [number, number])[]) {
  let memory: Memory = [];
  const all = sizes.map(([width, height]) => {
    const placed = places();
    memory = remember(memory, size(width, height), placed, true);
    return placed;
  });
  return { memory, all };
}

test("a size that comes back has the places it had, and one in between those of the nearest", () => {
  const { memory, all } = after([
    [600, 400],
    [600, 200],
  ]);
  expect(placesFor(memory, size(600, 400))).toBe(all[0]);
  expect(placesFor(memory, size(600, 200))).toBe(all[1]);
  expect(placesFor(memory, size(600, 380))).toBe(all[0]);
  expect(placesFor(memory, size(600, 205))).toBe(all[1]);
});

test("in the middle the larger size counts, which has left out fewer names", () => {
  const { memory, all } = after([
    [600, 400],
    [600, 200],
  ]);
  expect(placesFor(memory, size(600, 270))).toBe(all[0]);
});

test.each([
  ["wider", 800, 400],
  ["higher", 600, 520],
])(
  "in a view that is much %s than all before, no name is bound to a place",
  (_, width, height) => {
    const { memory } = after([[600, 400]]);
    expect(placesFor(memory, size(width, height)).size).toBe(0);
    const full = remember(
      [],
      size(600, 400),
      new Map([["a", {} as Kept]]),
      true,
    );
    expect(placesFor(full, size(width, height)).size).toBe(0);
    expect(placesFor(full, size(620, 410)).size).toBe(1);
  },
);

test("the latest places of a size replace those before, but not while the graph is yet to be fitted into it", () => {
  const { memory, all } = after([[600, 400]]);
  const [early, late] = [places(), places()];
  const onItsWay = remember(memory, size(600, 400), early, false);
  expect(placesFor(onItsWay, size(600, 400))).toBe(all[0]);
  const atRest = remember(onItsWay, size(600, 400), late, true);
  expect(placesFor(atRest, size(600, 400))).toBe(late);
  // Of a size that was not there before anything is better than nothing
  const other = remember(memory, size(500, 400), early, false);
  expect(placesFor(other, size(500, 400))).toBe(early);
});

test("after many sizes the first and largest one is still known, the latest too, and no more than twelve are kept", () => {
  const steps = Array.from(
    { length: 60 },
    (_, i) => [600 - 5 * i, 400] as const,
  );
  const { memory, all } = after(steps);
  expect(memory).toHaveLength(12);
  expect(placesFor(memory, size(600, 400))).toBe(all[0]);
  expect(placesFor(memory, size(305, 400))).toBe(all[59]);
});
