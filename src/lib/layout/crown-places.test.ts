// Above the middle of the radial layout in a wide view: rank over rank, each about over what it is joined to.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { arrange } from "./layout.ts";
import { RADIUS } from "./seen.ts";

// A character is 7 pixels wide
const width = (text: string) => 7 * text.length;

/** `pairs`: each "low>high", the higher one ranking above the lower one */
const dataOf = (pairs: string, label = (id: string) => id): GraphData => {
  const edges = pairs.split(" ").map((pair) => {
    const [source, target] = pair.split(">");
    return { source, target, type: "is_a" };
  });
  const ids = new Set(edges.flatMap(({ source, target }) => [source, target]));
  return { nodes: [...ids].map((id) => ({ id, label: label(id) })), edges };
};

// Three neighbours below the middle
const BELOW = "u>m v>m w>m";

const drawn = (pairs: string, label?: (id: string) => string) => {
  const data = dataOf(`${pairs} ${BELOW}`, label);
  const view = { width: 1280, height: 720 };
  const seen = { width, line: 16, view };
  const { places } = arrange(data, "radial", { center: ["m"] }, seen);
  return (id: string) => places.get(id)!;
};

test.each([
  // By the longest way up: b is under a, and c is under b as well as next to the middle
  ["a short and a long way up", "m>c m>b b>a a>top c>top", ["c b", "a", "top"]],
  ["a way round a corner", "m>a a>b b>c m>c", ["a", "b", "c"]],
  // The data name the node next to the middle first, which is also the far end of a long way
  [
    "a short cut to a long way",
    "m>c m>a a>b b>c c>d d>e",
    ["a", "b", "c", "d", "e"],
  ],
  [
    "two ways that meet twice",
    "m>a m>b a>c b>c c>d c>e d>f e>f",
    ["a b", "c", "d e", "f"],
  ],
])("%s: each rank is a row, over the rows below it", (_, pairs, ranks) => {
  const at = drawn(pairs);
  const heights = ranks.map((rank) => {
    const [first, ...rest] = rank.split(" ").map((id) => at(id).y);
    for (const y of rest) expect(y).toBe(first);
    return first;
  });
  expect(at("m").y).toBeLessThan(heights[0]);
  expect(heights).toEqual([...heights].sort((a, b) => a - b));
  expect(new Set(heights).size).toBe(ranks.length);
});

test.each([
  ["in the order of their children", "m>a m>b m>c a>x b>y c>z"],
  ["however the data name them", "m>a m>b m>c c>z b>y a>x"],
])("those over several parents stand %s", (_, pairs) => {
  const at = drawn(pairs);
  const order = (ids: string[]) =>
    [...ids].sort((one, other) => at(one).x - at(other).x);
  const overs: Record<string, string> = { a: "x", b: "y", c: "z" };
  expect(order(["x", "y", "z"])).toEqual(
    order(["a", "b", "c"]).map((id) => overs[id]),
  );
});

test("a rank is ordered by where its nodes belong, not by how the data name them", () => {
  // x is named first, but belongs between a and d, right of y over b
  const at = drawn("m>a m>b m>c m>d a>x b>y d>x");
  expect(at("y").x).toBeLessThan(at("x").x);
});

test("a single chain stands straight over the middle", () => {
  const at = drawn("m>a a>b b>c c>d");
  for (const id of ["a", "b", "c", "d"]) expect(at(id).x).toBeCloseTo(0, 0);
});

test("what stands next to the middle is spread about it", () => {
  const at = drawn("m>a m>b m>c");
  const xs = ["a", "b", "c"].map((id) => at(id).x).sort((a, b) => a - b);
  expect(xs[1]).toBeCloseTo(0, 0);
  expect(xs[0]).toBeCloseTo(-xs[2], 0);
});

test("a node over two stands between them, and one over one of several stands over that one", () => {
  const at = drawn("m>a m>b m>c a>ab b>ab c>over");
  const between = (at("a").x + at("b").x) / 2;
  expect(Math.abs(at("ab").x - between)).toBeLessThan(RADIUS);
  expect(Math.abs(at("over").x - at("c").x)).toBeLessThan(RADIUS);
});

test.each([
  ["short", 1],
  ["long", 3],
])(
  "%s names of one rank have their room: each stands clear of the next node",
  (_, times) => {
    const label = (id: string) => `${"a name ".repeat(times)}${id}`;
    const at = drawn("m>a m>b m>c", label);
    const row = ["a", "b", "c"].sort((one, other) => at(one).x - at(other).x);
    row.slice(1).forEach((id, i) => {
      // The name, and at least a character beside it, before the next node
      expect(at(id).x - at(row[i]).x).toBeGreaterThan(
        width(label(row[i])) + width("a"),
      );
    });
  },
);
