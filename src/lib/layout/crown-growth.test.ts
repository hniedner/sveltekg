// Above the middle of the radial layout, as the graph grows: what stood there keeps its order and hardly moves.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { Positions } from "./positions.ts";

/** Parents of the middle in this order, and three neighbours below it */
const under = (parents: readonly string[]): GraphData => ({
  nodes: ["m", "u", "v", "w", ...parents].map((id) => ({ id, label: id })),
  edges: [
    ...parents.map((target) => ({ source: "m", target, type: "is_a" })),
    ...["u", "v", "w"].map((source) => ({
      ...{ source, target: "m", type: "is_a" },
    })),
  ],
});

test.each([
  ["one more parent", ["a", "b", "c"], ["d", "c", "b", "a"]],
  ["one more, named between", ["a", "b"], ["b", "c", "a"]],
])(
  "%s: those above the middle keep their order and their places",
  (_, first, then) => {
    const positions = new Positions();
    const options = { center: ["m"] };
    const before = new Map(
      positions.update(under(first), "radial", options).positions,
    );
    const after = positions.update(under(then), "radial", options).positions;
    const order = (places: typeof after) =>
      [...first].sort((a, b) => places.get(a)!.x - places.get(b)!.x);
    expect(order(after)).toEqual(order(before));
    for (const id of then) expect(after.get(id)!.x).not.toBeNaN();
    // Each stays nearer to its old place than to that of the next one
    const xs = first.map((id) => before.get(id)!.x).sort((a, b) => a - b);
    const next = Math.min(...xs.slice(1).map((x, i) => x - xs[i]));
    for (const id of first) {
      const moved = Math.abs(after.get(id)!.x - before.get(id)!.x);
      expect(moved).toBeLessThan(next / 2);
    }
  },
);
