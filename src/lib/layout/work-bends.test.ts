// Edges bend round the nodes in their way, where there are few enough that a bend makes a line clearer.
import { expect, test } from "vitest";
import { bent } from "./bends.ts";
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
