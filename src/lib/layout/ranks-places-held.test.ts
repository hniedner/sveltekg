// What the places of a hierarchy say of the edges: which one holds a node, what a loop or an edge between two of one
// rank does, and how leaves that different relations hold stand.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { lettered, ranked } from "../../../test/ranks-places.ts";
import type { GraphData } from "../data.ts";

const bottomUp = { direction: "BT" } as const;
const sideways = { direction: "RL" } as const;
const NARROW = { width: 390, height: 480 };

// How far one node is below the next in their column, side by side
function rows(data: GraphData, ids: readonly string[]) {
  const { places } = ranked(lettered(data, 8), sideways);
  const at = ids.map((id) => places.get(id)!);
  expect(new Set(at.map((place) => place.x.toFixed(3))).size).toBe(1);
  return at.slice(1).map(({ y }, i) => Math.round(at[i].y - y));
}

test("a node stands under its parent by an edge that ranks, however near another of its rank is", () => {
  // `b` and `c` are as far from the root as `a`, and join `x` by another relation
  const data = graph(
    "r a b c x",
    "a>r:is_a b>r:is_a c>r:is_a x>a:is_a x>b:uses x>c:uses",
  );
  expect(ranked(lettered(data, 8), bottomUp).parents.get("x")).toBe("a");
});

test("a loop moves no node", () => {
  const edges = "a>r:is_a b>r:is_a c>a:is_a";
  for (const view of [undefined, NARROW]) {
    const drawn = (more: string) =>
      ranked(lettered(graph("r a b c", `${edges} ${more}`), 20), bottomUp, view)
        .places;
    expect(drawn("a>a:is_a r>r:uses b>b")).toEqual(drawn(""));
  }
});

test.each([
  ["from the one that comes first", "a>b:uses"],
  ["from the one that comes later", "b>a:uses"],
])(
  "in one column, the line of an edge %s between two of one rank goes round the nodes",
  (_, edge) => {
    const data = graph(
      "r a a1 a2 b h",
      `a>r:is_a b>r:is_a a1>a:is_a a2>a:is_a h>b:part_of ${edge}`,
    );
    const { lines } = ranked(lettered(data, 40), bottomUp, NARROW);
    expect(lines.at(-1)).toHaveProperty("round");
    // Those that hold a node under its parent run straight down to it, of any relation
    expect(lines.slice(0, -1).filter((line) => "round" in line)).toEqual([]);
  },
);

test("side by side, leaves that two different relations hold are told apart", () => {
  const within = (second: string) =>
    rows(graph("top a b c", `a>top:is_a b>top:part_of c>top:${second}`), [
      "b",
      "c",
    ])[0];
  expect(Math.abs(within("uses"))).toBeGreaterThan(Math.abs(within("part_of")));
});

test("a leaf that ranking edges hold is not set apart by a further relation", () => {
  // `a` and `b` hang under `p` and `q`; only the way in which `a` hangs under `q` differs
  const apart = (type: string) =>
    Math.abs(
      rows(
        graph(
          "top p q a b",
          `p>top:is_a q>top:is_a a>p:is_a a>q:${type} b>p:is_a b>q:is_a`,
        ),
        ["a", "b"],
      )[0],
    );
  expect(apart("uses")).toBe(apart("is_a"));
});
