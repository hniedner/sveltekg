// Edges bend round the nodes in their way, where there are few enough that a bend makes a line clearer.
import { expect, test } from "vitest";
import { bendsOf, bent } from "./bends.ts";
import { pointOn } from "./line.ts";
import type { Place } from "./place.ts";
import { graph } from "../../../test/graphs.ts";

// So many nodes in a row, and an edge from the first to the third, past the second
function inARow(count: number) {
  const ids = Array.from({ length: count }, (_, i) => `n${i}`);
  const places = new Map<string, Place>(
    ids.map((id, i) => [id, { x: 100 * i, y: 0 }]),
  );
  return bent(graph(ids.join(" "), "n0>n2"), places);
}

test.each([
  ["100", 100, true],
  ["1,000", 1000, false],
])("among %s nodes an edge bends round one in its way: %s", (_, count, is) => {
  const [line] = inARow(count);
  expect("bend" in line && line.bend !== 0).toBe(is);
});

const [FROM, TO] = [
  { x: 0, y: 0 },
  { x: 400, y: 0 },
];

// The bend of an edge that has so many nodes on each of these bends, side by side
function past(onBends: readonly (readonly [bend: number, count: number])[]) {
  const inTheWay = onBends.flatMap(([bend, count]) =>
    Array.from({ length: count }, (_, i) =>
      pointOn({ bend }, FROM, TO, 0.45 + 0.05 * i),
    ),
  );
  const ids = inTheWay.map((_, i) => `n${i}`);
  const places = new Map([
    ...([
      ["from", FROM],
      ["to", TO],
    ] as const),
    ...ids.map((id, i) => [id, inTheWay[i]] as const),
  ]);
  const data = graph(["from", "to", ...ids].join(" "), "from>to");
  return bendsOf(data, places, { clear: 3 }).get(0) ?? 0;
}

const BENDS = [0, 0.04, -0.04, 0.08, -0.08, 0.125, -0.125];

test("a line that finds nodes in its way bends a little further each time, to one side and then to the other", () => {
  const found = BENDS.map((_, i) =>
    past(BENDS.slice(0, i).map((bend) => [bend, 1])),
  );
  expect(found).toEqual(BENDS);
});

test("where nodes are in every way a line passes the fewest, and of several such ways it takes the straightest", () => {
  const onEach = (few: readonly number[]) =>
    BENDS.map((bend) => [bend, few.includes(bend) ? 1 : 2] as const);
  expect(past(onEach([-0.04, 0.08]))).toBe(-0.04);
  expect(past(onEach([]))).toBe(0);
});
