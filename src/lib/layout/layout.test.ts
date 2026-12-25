// Where the layouts put nodes, without a drawing. Every claim holds at any scale.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { layOut, type LayoutName } from "./layout.ts";
import { placeNew } from "./place-new.ts";
import { boxOf } from "./place.ts";
import {
  distance,
  graph,
  numbered,
  SHAPES,
  spot,
} from "../../../test/graphs.ts";

const LAYOUTS = [
  "force",
  "hierarchy",
  "radial",
  "concentric",
  "grid",
  "auto",
] as const;

// The ids that have no finite place of their own, and the places of no node
function misplaced(
  { nodes }: GraphData,
  at: ReadonlyMap<string, { x: number; y: number }>,
): string[] {
  const taken: { x: number; y: number }[] = [];
  const wrong = nodes.flatMap(({ id }) => {
    const here = at.get(id);
    if (!here || !Number.isFinite(here.x) || !Number.isFinite(here.y))
      return [id];
    const shared = taken.some((there) => distance(here, there) < 1e-6);
    taken.push(here);
    return shared ? [id] : [];
  });
  return at.size === nodes.length ? wrong : [...wrong, `${at.size} places`];
}

test.each(
  LAYOUTS.flatMap((name) =>
    Object.keys(SHAPES).map((shape) => [name, shape] as const),
  ),
)("%s gives every node of %s a finite place of its own", (name, shape) => {
  const data = SHAPES[shape];
  expect(misplaced(data, layOut(data, name, {}))).toEqual([]);
});

const mixed = () =>
  graph(
    numbered.join(" "),
    numbered
      .slice(1, 24)
      .map((id, i) => `${id}>n${Math.floor(i / 2)}`)
      .join(" "),
  );

test.each(LAYOUTS)("%s gives the same places for the same data", (name) => {
  expect([...layOut(mixed(), name, {})]).toEqual([
    ...layOut(mixed(), name, {}),
  ]);
});

const family = graph(
  "child other parent top",
  "child>parent other>parent parent>top",
);

test("a hierarchy without a direction is that of bottom to top or right to left", () => {
  const drawn = (direction?: "BT" | "RL") => [
    ...layOut(family, "hierarchy", { direction }),
  ];
  expect([drawn("BT"), drawn("RL")]).toContainEqual(drawn());
});

test.each([
  ["BT", "y", 1],
  ["TB", "y", -1],
  ["LR", "x", 1],
  ["RL", "x", -1],
] as const)(
  "a hierarchy with direction %s puts each parent beyond its child along %s (%i)",
  (direction, axis, sign) => {
    const at = spot(layOut(family, "hierarchy", { direction }));
    for (const [child, parent] of [
      ["child", "parent"],
      ["other", "parent"],
      ["parent", "top"],
    ])
      expect(sign * (at(parent)[axis] - at(child)[axis])).toBeGreaterThan(0);
  },
);

test("a hierarchy ranks along the named edge types only; a node without one stands after its neighbour, not as a root, an isolated one beyond the ranks", () => {
  const data = graph("a b c alone", "a>b:is_a c>b:part_of");
  const at = spot(
    layOut(data, "hierarchy", { direction: "BT", hierarchyTypes: ["is_a"] }),
  );
  const rank = at("b").y - at("a").y;
  expect(rank).toBeGreaterThan(0);
  // Its edge leads to b, which ranks it in no case above that
  expect(at("c").y).toBeLessThan(at("b").y - rank / 2);
  const { y } = at("alone");
  expect(y > at("b").y || y < at("a").y).toBe(true);
  // Without the names every edge ranks
  const all = spot(layOut(data, "hierarchy", { direction: "BT" }));
  expect(all("c").y).toBeLessThan(all("b").y);
});

// A chain from one node, so long that radial has rings
function chained(ids: string, edges: string, from: string): GraphData {
  const tail = Array.from({ length: 100 }, (_, i) => `t${i}`);
  const links = tail.map((id, i) => `${i ? tail[i - 1] : from}>${id}`);
  return graph(`${ids} ${tail.join(" ")}`, `${edges} ${links.join(" ")}`);
}

test("radial puts many nodes on rings by their steps from the centre, edges taken either way, the unreachable outermost", () => {
  const data = chained("u v r a b c d", "r>a b>a b>c d>r u>v", "c");
  const at = spot(layOut(data, "radial", { center: ["r"] }));
  const [a, b, c, d, u, v] = [..."abcduv"].map((id) =>
    distance(at(id), at("r")),
  );
  expect(a).toBeGreaterThan(0);
  expect(d).toBeCloseTo(a);
  expect(b).toBeGreaterThan(a * 1.1);
  expect(c).toBeGreaterThan(b * 1.1);
  expect(u).toBeGreaterThan(distance(at("t99"), at("r")));
  expect(v).toBeCloseTo(u);
});

test("radial with many nodes and two centres puts both inside the ring of their neighbours", () => {
  const data = chained("p q x w y", "p>x x>y q>w", "y");
  const at = spot(layOut(data, "radial", { center: ["p", "q"] }));
  const middle = {
    x: (at("p").x + at("q").x) / 2,
    y: (at("p").y + at("q").y) / 2,
  };
  const [p, q, x, w, y] = [..."pqxwy"].map((id) => distance(at(id), middle));
  expect(x).toBeGreaterThan(Math.max(p, q) * 1.1);
  expect(w).toBeCloseTo(x);
  expect(y).toBeGreaterThan(x * 1.1);
});

const radial = (data: GraphData, center?: string[]) => [
  ...layOut(data, "radial", { center }),
];

test("radial ignores a centre id it does not know", () => {
  const data = graph("a b c d", "a>b b>c b>d");
  expect(radial(data, ["nope", "c"])).toEqual(radial(data, ["c"]));
  expect(radial(data, ["nope"])).toEqual(radial(data, ["b"]));
});

test.each([
  ["d m n e", "m"],
  ["d n m e", "n"],
])(
  "radial without a centre takes the node with the most edges, of %s the first: %s",
  (ids, centre) => {
    const data = graph(ids, "d>m m>n n>e");
    expect(radial(data)).toEqual(radial(data, [centre]));
  },
);

test("concentric puts nodes with more edges further in", () => {
  const data = graph("c d a b hub", "hub>a hub>b hub>c d>hub a>b");
  const at = spot(layOut(data, "concentric", {}));
  const [a, b, c, d] = [..."abcd"].map((id) => distance(at(id), at("hub")));
  expect(a).toBeGreaterThan(0);
  expect(b).toBeCloseTo(a);
  expect(c).toBeGreaterThan(a * 1.1);
  expect(d).toBeCloseTo(c);
});

test("force puts the nodes of an edge close together and others apart", () => {
  const data = graph(
    numbered.join(" "),
    numbered
      .slice(1)
      .map((id, i) => `${id}>n${Math.floor(i / 3)}`)
      .join(" "),
  );
  const at = spot(layOut(data, "force", {}));
  const mean = (values: number[]) =>
    values.reduce((a, b) => a + b, 0) / values.length;
  const linked = mean(
    data.edges.map((edge) => distance(at(edge.source), at(edge.target))),
  );
  const any = mean(
    numbered.flatMap((a) => numbered.map((b) => distance(at(a), at(b)))),
  );
  expect(linked).toBeLessThan(any / 2);
});

test("a grid of 30 nodes is roughly square", () => {
  const places = [...layOut(SHAPES["30 isolated nodes"], "grid", {}).values()];
  for (const axis of ["x", "y"] as const) {
    const lines = new Set(places.map((place) => place[axis].toFixed(6))).size;
    expect(lines).toBeGreaterThanOrEqual(4);
    expect(lines).toBeLessThanOrEqual(8);
  }
});

test.each<[string, string[] | undefined, LayoutName]>([
  ["names a type of the data", ["is_a"], "hierarchy"],
  ["names a type the data has not", ["broader"], "force"],
  ["is absent", undefined, "force"],
])("auto, when hierarchyTypes %s, is %s", (_, hierarchyTypes, same) => {
  // No tree: a circle, so only the named type can make it a hierarchy
  const data = graph("a b c d", "a>b:is_a c>b:is_a d>c:part_of a>d:is_a");
  const options = { hierarchyTypes };
  expect([...layOut(data, "auto", options)]).toEqual([
    ...layOut(data, same, options),
  ]);
});

// The first has many parents to a node and many cycles; the second is deeper than a walk by recursion can go
const dense = graph(
  Array.from({ length: 300 }, (_, i) => `n${i}`).join(" "),
  Array.from(
    { length: 3000 },
    (_, i) => `n${(i * 7919) % 300}>n${(i * 104729 + 13) % 300}`,
  ).join(" "),
);
const chain = graph(
  Array.from({ length: 10000 }, (_, i) => `n${i}`).join(" "),
  Array.from({ length: 9999 }, (_, i) => `n${i}>n${i + 1}`).join(" "),
);
test("a hierarchy places every node of a dense graph with cycles, each apart", () => {
  expect(misplaced(dense, layOut(dense, "hierarchy", {}))).toEqual([]);
});

test("a hierarchy ranks a chain of 10,000", () => {
  const at = spot(layOut(chain, "hierarchy", { direction: "BT" }));
  expect(at("n9999").y).toBeGreaterThan(at("n5000").y);
  expect(at("n5000").y).toBeGreaterThan(at("n0").y);
});

test("a hierarchy puts every parent beyond its child, also where a child has several, and over the middle of its family", () => {
  const data = graph("a b c d e f", "e>d d>c c>a e>a d>b b>a f>c");
  const at = spot(layOut(data, "hierarchy", { direction: "BT" }));
  for (const { source, target } of data.edges)
    expect(at(target).y).toBeGreaterThan(at(source).y);
  const tree = spot(
    layOut(
      graph("p x y z x1 y1 z1", "x>p y>p z>p x1>x y1>y z1>z"),
      "hierarchy",
      { direction: "BT" },
    ),
  );
  const columns = ["x", "y", "z"].map((id) => tree(id).x);
  expect(tree("p").x).toBeCloseTo(
    (Math.min(...columns) + Math.max(...columns)) / 2,
  );
});

test("a hierarchy puts siblings on the side of their other parents", () => {
  // Read in the order of the data, the edges to p and q would cross
  const data = graph(
    "p q top v w1 w2 w3 x y",
    "v>p w1>q w2>q w3>q x>top y>top x>q y>p",
  );
  const at = spot(layOut(data, "hierarchy", {}));
  expect(Math.sign(at("x").x - at("y").x)).toBe(
    Math.sign(at("q").x - at("p").x),
  );
});

// Three nodes far apart, placed by the test
const before = new Map([
  ["a", { x: 0, y: 0 }],
  ["far", { x: 1000, y: 0 }],
  ["top", { x: 0, y: 1000 }],
]);

function grown(ids: string, edges = "") {
  const data = graph(`a far top ${ids}`, edges);
  const after = placeNew(data, before);
  expect(misplaced(data, after)).toEqual([]);
  for (const [id, place] of before) expect(after.get(id)).toEqual(place);
  return spot(after);
}

test.each([
  ["one new neighbour", "m", "a>m"],
  ["several new neighbours, by edges either way", "m n o", "a>m n>a a>o"],
  ["a chain of new nodes", "o n m", "m>n n>o a>m"],
])("%s goes near the node it hangs on", (_, ids, edges) => {
  const at = grown(ids, edges);
  for (const id of ids.split(" "))
    for (const other of ["far", "top"])
      expect(distance(at(id), at("a"))).toBeLessThan(
        distance(at(id), at(other)),
      );
});

test("new nodes without a placed neighbour go outside the box of the rest", () => {
  const at = grown("m n");
  for (const id of ["m", "n"]) {
    const { x, y } = at(id);
    expect(x < 0 || x > 1000 || y < 0 || y > 1000).toBe(true);
  }
});

test("a second expansion of one node puts nothing on the first", () => {
  const first = placeNew(graph("a far top m", "a>m"), before);
  const data = graph("a far top m n", "a>m a>n");
  expect(misplaced(data, placeNew(data, first))).toEqual([]);
});

test("a thousand new nodes on one are placed apart", () => {
  const ids = Array.from({ length: 1000 }, (_, i) => `n${i}`);
  const data = graph(
    `a far top ${ids.join(" ")}`,
    ids.map((id) => `${id}>a`).join(" "),
  );
  expect(misplaced(data, placeNew(data, before))).toEqual([]);
});

test("a node that left the data has no place", () => {
  expect([...placeNew(graph("a top"), before).keys()].sort()).toEqual([
    "a",
    "top",
  ]);
});

test.each([
  [
    "several places",
    [
      [-3, 2],
      [5, 7],
      [1, -4],
    ],
    { x: [-3, 5], y: [-4, 7] },
  ],
  [
    "places away from the origin",
    [
      [10, 20],
      [12, 21],
    ],
    { x: [10, 12], y: [20, 21] },
  ],
  ["none", [], { x: [0, 0], y: [0, 0] }],
])("the box around %s", (_, places, box) => {
  const at = new Map(places.map(([x, y], index) => [`${index}`, { x, y }]));
  expect(boxOf(at)).toEqual(box);
});

test.each(["hierarchical", "toString", null, 3])(
  "a layout of %s, as from an address, is taken for auto",
  (unknown) => {
    const data = graph("a b c d", "a>b b>c b>d");
    const options = {};
    expect(layOut(data, unknown as "auto", options)).toEqual(
      layOut(data, "auto", options),
    );
  },
);
