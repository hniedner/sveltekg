// Above the middle of the radial layout, as the graph grows: what stood there keeps its order and hardly moves.
import { expect, test } from "vitest";
import { ids } from "../../../test/radial-draws.ts";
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
    // None moves much more than half the way to the next one
    const xs = first.map((id) => before.get(id)!.x).sort((a, b) => a - b);
    const next = Math.min(...xs.slice(1).map((x, i) => x - xs[i]));
    for (const id of first) {
      const moved = Math.abs(after.get(id)!.x - before.get(id)!.x);
      expect(moved).toBeLessThan(0.6 * next);
    }
  },
);

// So many parents of the middle, with nodes over them by turns; then more parents, listed from this place on
const grown = (parents: number, over: number, more: number, from: number) => {
  const [stood, high] = [ids("p", parents), ids("o", over)];
  const dataOf = (all: readonly string[]): GraphData => {
    const { nodes, edges } = under(all);
    return {
      nodes: [...nodes, ...high.map((id) => ({ id, label: id }))],
      edges: [
        ...edges,
        ...high.map((target, i) => ({
          ...{ source: stood[i % parents], target, type: "is_a" },
        })),
      ],
    };
  };
  const positions = new Positions();
  const options = { center: ["m"] };
  const now = [
    ...stood.slice(0, from),
    ...ids("new", more),
    ...stood.slice(from),
  ];
  const [before, after] = [stood, now].map(
    (all) =>
      new Map(positions.update(dataOf(all), "radial", options).positions),
  );
  return { rows: [stood, high], before, after };
};

test("however many come over the middle, and wherever they are listed, those that stood keep their order", () => {
  const wrong: string[] = [];
  for (let parents = 2; parents <= 6; parents += 1)
    for (let over = 0; over <= 3; over += 1)
      for (let more = 1; more <= 3; more += 1)
        for (let from = 0; from <= parents; from += 1) {
          const { rows, before, after } = grown(parents, over, more, from);
          const isKept = rows.every((row) => {
            const [was, is] = [before, after].map((places) =>
              [...row].sort((a, b) => places.get(a)!.x - places.get(b)!.x),
            );
            return was.join() === is.join();
          });
          if (!isKept) wrong.push(`${parents} ${over} ${more} ${from}`);
        }
  expect(wrong).toEqual([]);
});
