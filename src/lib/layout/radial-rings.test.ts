// The rings of a large radial layout, as the graph grows.
import { expect, test } from "vitest";
import { crossings, median, random } from "../../../test/graphs.ts";
import {
  familiesOf,
  radiusOf,
  twoHubs,
  without,
  type Spec,
} from "../../../test/ringed.ts";
import type { GraphData } from "../data.ts";
import { layOut } from "./layout.ts";
import type { Places } from "./place.ts";
import { Positions } from "./positions.ts";

// So many nodes in the middle, others that hang on one another round them, and some that hang on none
function ringed(size: number, centres: number, loose: number): GraphData {
  const next = random(7);
  const ids = Array.from({ length: size - loose }, (_, i) => `n${i}`);
  const alone = Array.from({ length: loose }, (_, i) => `loose${i}`);
  return {
    nodes: [...ids, ...alone].map((id) => ({ id, label: id })),
    edges: ids.slice(1).map((source, i) => ({
      source,
      target: ids[i < centres - 1 ? i : Math.floor(next() ** 2 * (i + 1))],
      type: "is_a",
    })),
  };
}

test.each([
  ["with nodes that hang on none", 1, 30],
  ["round two nodes", 2, 0],
  ["round three nodes", 3, 0],
])("rings %s stay where they are as one node is added", (_, centres, loose) => {
  const data = ringed(150, centres, loose);
  const center = Array.from({ length: centres }, (_, i) => `n${i}`);
  const positions = new Positions();
  const before = new Map(
    positions.update(data, "radial", { center }).positions,
  );
  const added = {
    nodes: [...data.nodes, { id: "new", label: "new" }],
    edges: [...data.edges, { source: "new", target: "n9", type: "is_a" }],
  };
  const after = positions.update(added, "radial", { center }).positions;
  const moves = data.nodes.map(({ id }) => {
    const [from, to] = [before.get(id)!, after.get(id)!];
    return Math.hypot(to.x - from.x, to.y - from.y);
  });
  // Two nodes of a ring are 60 apart
  expect(median(moves)).toBeLessThan(30);
  expect(Math.max(...moves)).toBeLessThan(600);
});

test.each<[string, Spec, number]>([
  [
    "where going across would take more room than it saves",
    [
      [
        [[1], [3, 1, 1, 27, 1, 1, 13], 1, [1], 3, 1, 3],
        [26],
        2,
        [1],
        2,
        [2],
        2,
      ],
      1,
    ],
    1400,
  ],
  [
    "where only few need much room",
    [[[[1], [6, 1, 27, 1, 13], [1]], [3], 1, [2], 8, [29], 2, [1], 2, [2], 2]],
    1400,
  ],
])("no line of the tree crosses another %s", (_, spec, rim) => {
  const data = familiesOf(spec);
  const places = layOut(data, "radial", { center: ["n0"] });
  expect(crossings(data, places)).toBe(0);
  expect(radiusOf(places)).toBeLessThan(rim);
});

test.each<[string, GraphData, number]>([
  ["one of two hubs has most of the nodes", twoHubs(10, 250), 3000],
  ["both hubs have many", twoHubs(20, 150), 2000],
  [
    "one large family lies deep down",
    familiesOf([[9, [[23, [[[45]]]]]], [1], [10], [11, 1]]),
    1200,
  ],
  [
    "large families hang on each other",
    familiesOf([7, [11, [8, [1], [24], [[22], 9], [17], 1], [20], 1], 1]),
    1650,
  ],
])(
  "where %s the rings grow no further than needed, and the picture stays small",
  (_, data, rim) => {
    const places = layOut(data, "radial", { center: ["n0"] });
    expect(radiusOf(places)).toBeLessThan(rim);
  },
);

test("as some nodes go and the rings stay as they were, no line comes to cross another", () => {
  const data = familiesOf([[1, [46], 18, 1, 13, [2], 5], [2, [[3]]], 4]);
  const positions = new Positions();
  const draw = (graph: GraphData) =>
    positions.update(graph, "radial", { center: ["n0"] }).positions;
  draw(data);
  // Every tenth node, with what hangs it on the others
  const rest = without(data, (id) => id !== "n0" && +id.slice(1) % 10 === 0);
  expect(crossings(rest, draw(rest))).toBe(0);
});

test("the children of a node with a large family all stand on its side of the middle", () => {
  const places = layOut(twoHubs(40, 60), "radial", { center: ["n0"] });
  const hub = places.get("n1")!;
  const behind = Array.from({ length: 60 }, (_, i) => `n${i + 41}`).filter(
    (id) => {
      const { x, y } = places.get(id)!;
      return x * hub.x + y * hub.y <= 0;
    },
  );
  expect(behind).toEqual([]);
});

// Twenty nodes in the middle and many round them; then only `left` of the twenty, and `leaves` round those
function lessInTheMiddle(left: number, leaves: number) {
  const hung = (middle: number, count: number): GraphData => {
    const top = Array.from({ length: middle }, (_, i) => `c${i}`);
    const under = Array.from({ length: count }, (_, i) => `l${i}`);
    return {
      nodes: [...top, ...under].map((id) => ({ id, label: id })),
      edges: under.map((source, i) => ({
        source,
        target: top[i % middle],
        type: "is_a",
      })),
    };
  };
  const center = Array.from({ length: 20 }, (_, i) => `c${i}`);
  const positions = new Positions();
  const draw = (data: GraphData) =>
    new Map(positions.update(data, "radial", { center }).positions);
  return { before: draw(hung(20, 190)), after: draw(hung(left, leaves)) };
}

// Across a ring whose middle is where the nodes' own is
function across(places: Places): number {
  const all = [...places].filter(([id]) => id.startsWith("l"));
  const xs = all.map(([, { x }]) => x);
  return Math.max(...xs) - Math.min(...xs);
}

test("as half of the nodes in the middle go, the ring round them stays as large", () => {
  const { before, after } = lessInTheMiddle(10, 150);
  expect(across(after)).toBeGreaterThan(0.95 * across(before));
});

test("as all in the middle but one go, that one stands in the middle of the ring", () => {
  const { after } = lessInTheMiddle(1, 190);
  const middle = after.get("c0")!;
  const away = [...after]
    .filter(([id]) => id !== "c0")
    .map(([, { x, y }]) => Math.hypot(x - middle.x, y - middle.y));
  expect(Math.max(...away) - Math.min(...away)).toBeLessThan(1);
});

// Not where they stood on both sides of the ray from the middle to the left: there the order starts anew
test("children whose parent is new, all on the right of the middle, stay in the order in which they stood", () => {
  const nodes = Array.from({ length: 150 }, (_, i) => `n${i}`);
  const to = (target: string) => (source: string) => ({
    source,
    target,
    type: "is_a",
  });
  const dataOf = (ids: readonly string[], edges: GraphData["edges"]) => ({
    nodes: ids.map((id) => ({ id, label: id })),
    edges,
  });
  const [middle, ...rest] = nodes;
  const some = rest.slice(20, 30);
  const positions = new Positions();
  const options = { center: [middle] };
  positions.update(dataOf(nodes, rest.map(to(middle))), "radial", options);
  // The new parent stands between them and the middle, and the data has them the other way round
  const others = rest.filter((id) => !some.includes(id));
  const after = positions.update(
    dataOf(
      [middle, "new", ...others, ...some.toReversed()],
      [
        to(middle)("new"),
        ...others.map(to(middle)),
        ...some.toReversed().map(to("new")),
      ],
    ),
    "radial",
    options,
  ).positions;
  const at = (id: string) => after.get(id)!;
  const { x, y } = at("new");
  const off = (id: string) => {
    const angle = Math.atan2(at(id).y, at(id).x) - Math.atan2(y, x);
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  };
  expect([...some].sort((a, b) => off(a) - off(b))).toEqual(some);
});
