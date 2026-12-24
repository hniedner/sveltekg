// The places of a hierarchy whose ranks stand side by side: what is kept free in a column and between two columns.
import { expect, test } from "vitest";
import { expansions, graph } from "../../../test/graphs.ts";
import {
  covered,
  DOT,
  lettered,
  nameBoxes,
  ranked,
} from "../../../test/ranks-places.ts";
import type { GraphData } from "../data.ts";

const side = { direction: "RL" } as const;

// Names over nodes with children at two depths, leaves beside their parents, and a node with two parents
const family = graph(
  "top a b a1 a2 a3 b1 b2 c",
  "a>top:is_a b>top:is_a a1>a:is_a a2>a:is_a a3>a:is_a b1>b:is_a b2>b1:is_a b2>a:is_a c>top:is_a",
);

test.each([
  ["a family with names of one length", lettered(family, 14)],
  [
    "one long name over its node",
    lettered(family, 6, { a: 27, b: 3, c: 2, b1: 24 }),
  ],
  ["one long name of a leaf", lettered(family, 6, { a1: 28, c: 25, b2: 22 })],
] as [string, GraphData][])(
  "%s: side by side, no name lies on another name or on a dot",
  (_, data) => {
    expect(covered(data, ranked(data, side))).toEqual([]);
  },
);

test("an edge that runs through ranks takes no room for the name at its end", () => {
  // `x` is four ranks from the root and hangs on it as well
  const chain = graph(
    "r a b c x",
    "a>r:is_a b>a:is_a c>b:is_a x>c:is_a x>r:is_a",
  );
  const columns = (letters: number) => {
    const { places } = ranked(lettered(chain, 8, { x: letters }), side);
    return ["a", "b", "c"].map((id) => places.get(id)!.x - places.get("r")!.x);
  };
  expect(columns(30)).toEqual(columns(8));
});

test("between two columns of names over their nodes little is free", () => {
  const data = lettered(graph("r a b c", "a>r:is_a b>a:is_a c>b:is_a"), 20);
  const drawn = ranked(data, side);
  const boxes = new Map(nameBoxes(data, drawn).map((box) => [box.id, box]));
  const free = boxes.get("b")!.x[0] - boxes.get("a")!.x[1];
  expect(free).toBeGreaterThan(0);
  // Less than two dots are wide, beyond what the names need
  expect(free).toBeLessThan(3 * DOT);
});

// From one node down to the next in the same column
function downBy(data: GraphData, ids: readonly string[]) {
  const { places } = ranked(data, side);
  const at = ids.map((id) => places.get(id)!);
  expect(new Set(at.map((place) => place.x.toFixed(3))).size).toBe(1);
  return at.slice(1).map(({ y }, i) => Math.round(at[i].y - y));
}

test("leaves that another relation holds stand further from those before them", () => {
  const data = lettered(
    graph("top a b c d", "a>top:is_a b>top:is_a c>top:part_of d>top:part_of"),
    8,
  );
  const [within, between, again] = downBy(data, ["a", "b", "c", "d"]);
  expect(again).toBe(within);
  expect(between).toBeGreaterThan(within + 4);
});

test("a leaf stands as near to a node with children whatever relation holds it", () => {
  const under = (type: string) => {
    const data = graph("top p a q", `a>top:${type} p>top:is_a q>p:is_a`);
    return Math.abs(downBy(lettered(data, 8), ["a", "p"])[0]);
  };
  expect(under("part_of")).toEqual(under("is_a"));
});

// With the second edge of `x` a line runs through the rank of `a` and `s`
test.each([
  ["a leaf", ""],
  ["a node with a child", "y>x:is_a"],
])(
  "the edge to %s takes less room in a rank that it runs through than a row of names",
  (_, child) => {
    const apart = (edge: string) => {
      const data = graph(
        "r a s t b x y".slice(0, child ? undefined : -2),
        `a>r:is_a s>r:is_a t>s:is_a b>a:is_a x>b:is_a ${child} ${edge}`,
      );
      return Math.abs(downBy(lettered(data, 8), ["a", "s"])[0]);
    };
    const more = apart("x>r:is_a") - apart("");
    expect(more).toBeGreaterThan(0);
    expect(more).toBeLessThan(20);
  },
);

test("an edge that runs through a rank is no leaf that a leaf of another relation keeps away from", () => {
  const data = graph(
    "r a w b x",
    "a>r:is_a w>r:part_of b>a:is_a x>b:is_a x>r:is_a",
  );
  const [down] = downBy(lettered(data, 8), ["a", "w"]);
  expect(down).toBeGreaterThan(20);
  // Two rows of names, with the edge between `a` and `w`
  expect(down).toBeLessThan(40);
});

test("a long name over a node takes a second line before it is cut", () => {
  const data = lettered(graph("r a b", "a>r:is_a b>a:is_a"), 8, { a: 70 });
  expect(ranked(data, side).names.get("a")).toMatchObject({
    side: "above",
    lines: 2,
  });
});

test("a hierarchy of a hundred nodes, side by side, has no name on another name or on a dot", () => {
  const data = lettered(expansions(9, 8, 97, 1)(97), 10);
  expect(covered(data, ranked(data, side))).toEqual([]);
});

test("seen smaller, ranks with room spread, and the picture is hardly taller for it than its fullest rank", () => {
  const data = lettered(
    graph("r a a1 b c c1", "a>r:is_a a1>a:is_a b>r:is_a c>a:is_a c1>a1:is_a"),
    8,
  );
  const view = { width: 500, height: 800 };
  const places = [...ranked(data, side, view).places.values()];
  const ys = places.map(({ y }) => y);
  const height = Math.max(...ys) - Math.min(...ys);
  // Two names at most stand in a rank, a row of 20 apart
  expect(height).toBeGreaterThanOrEqual(20);
  expect(height).toBeLessThan(20 * 1.2);
});
