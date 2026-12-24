// How the edges of the drawn graph look and where their lines run: by the layout, the ground and each other.
import { expect, test } from "vitest";
import type { GraphData } from "./data.ts";
import { FULL, type Sight } from "./edge-look.ts";
import { middleOf, pointsOf } from "./edge-line.ts";
import { Keys, putNodes, restyle, toGraph } from "./graph.ts";
import type { RunOf } from "./layout/drawn.ts";
import type { Place, Places } from "./layout/place.ts";
import { resolveStyles, type StyleRules } from "./style.ts";
import type { GraphEdge } from "./types.ts";

const PLACES: Places = new Map([
  ["a", { x: 10, y: 10 }],
  ["b", { x: 110, y: 110 }],
]);

function drawn(
  edges: readonly GraphEdge[],
  runOf: RunOf = () => ({}),
  props: StyleRules = {},
  places = PLACES,
  sight: Sight = FULL,
) {
  const nodes = [...places.keys()].map((id) => ({ id, label: id }));
  const data: GraphData = { nodes, edges };
  const styles = resolveStyles(data, props);
  const lines = { runOf, sight };
  const graph = toGraph(data, styles, places, new Keys(), lines);
  return { graph, styles };
}

type Graph = ReturnType<typeof drawn>["graph"];

const flipped = ({ x, y }: Place) => ({ x, y: -y });

// The middle of each edge, in the graph
const middles = (graph: Graph) =>
  graph.mapEdges((_key, edge, _source, _target, from, to) =>
    flipped(middleOf(flipped(from), flipped(to), edge)),
  );

const apart = ([one, other]: Place[]) =>
  Math.hypot(one.x - other.x, one.y - other.y);

// Of a colour written as #rrggbb, by WCAG
function luminance(color: string) {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const share = parseInt(color.slice(at, at + 2), 16) / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
const contrast = (one: string, other: string) => {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
};

const OUTLINE: RunOf = ({ type }) => ({ isMain: type === "is_a" });

test.each([
  ["light", "#ffffff"],
  ["dark", "#000000"],
] as const)(
  "on a %s ground the outline stands out more than the other edges, which are seen too, and is wider",
  (ground, color) => {
    const edges = [
      { source: "a", target: "b", type: "is_a" },
      { source: "a", target: "b", type: "part_of" },
    ];
    const { graph } = drawn(edges, OUTLINE, {}, PLACES, { ground, share: 1 });
    const [other, main] = graph.mapEdges((_, edge) => edge);
    expect(contrast(other.color, color)).toBeGreaterThanOrEqual(3);
    expect(contrast(main.color, color)).toBeGreaterThan(
      contrast(other.color, color),
    );
    expect(main.width).toBeGreaterThan(other.width);
  },
);

test("the other edges are drawn under the outline, each kind in the order of the data", () => {
  const edges = ["is_a", "x", "is_a", "y"].map((type, i) => ({
    source: "a",
    target: "b",
    type,
    label: String(i),
  }));
  const { graph } = drawn(edges, OUTLINE);
  expect(graph.mapEdges((_, { label }) => label)).toEqual(["1", "3", "0", "2"]);
});

test("an edge that the data have twice is drawn once", () => {
  const edge = { source: "a", target: "b", type: "is_a" };
  const { graph } = drawn([edge, { ...edge }, { ...edge, label: "too" }]);
  expect(graph.size).toBe(2);
});

const curvedOwn: StyleRules = {
  edgeStyle: ({ type }) => ({ curved: type === "own" }),
};
// So many nodes that their keys in the graph have two digits
const MANY: Places = new Map(
  Array.from({ length: 12 }, (_, i) => [`n${i}`, { x: 100 * i, y: 10 * i }]),
);

test.each([
  ["one there and one back", "a b", "b a", PLACES],
  ["a straight one and a curve of the application's", "a b", "a b own", PLACES],
  ["there and back among many nodes", "n10 n11", "n11 n10", MANY],
  ["straight and curved among many nodes", "n10 n11", "n10 n11 own", MANY],
  ["both the other way round", "b a", "b a own", PLACES],
  ["the curve first, the other way round", "b a own", "b a", PLACES],
  [
    "the curve one way and the straight one the other",
    "a b own",
    "b a",
    PLACES,
  ],
  [
    "the straight one one way and the curve the other",
    "a b",
    "b a own",
    PLACES,
  ],
  ["a curve each way", "a b own", "b a own", PLACES],
])(
  "two edges between the same nodes lie apart: %s",
  (_, one, other, places) => {
    const edges = [one, other].map((words) => {
      const [source, target, type] = words.split(" ");
      return { source, target, type };
    });
    const { graph } = drawn(edges, undefined, curvedOwn, places);
    const [from, to] = [edges[0].source, edges[0].target].map((id) =>
      places.get(id)!,
    );
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    expect(apart(middles(graph))).toBeGreaterThan(long / 10);
  },
);

test.each([
  ["with the curve first", ["own", "", "other"]],
  ["with the curve last", ["", "other", "own"]],
])("each two of three edges lie apart, %s", (_, types) => {
  const edges = types.map((type) => ({ source: "a", target: "b", type }));
  const { graph } = drawn(edges, undefined, curvedOwn);
  const [one, two, three] = middles(graph);
  for (const pair of [
    [one, two],
    [two, three],
    [three, one],
  ])
    expect(apart(pair)).toBeGreaterThan(10);
});

const PAIR = [
  { source: "a", target: "b" },
  { source: "a", target: "b", type: "other" },
];
const RANKED: RunOf = () => ({ line: { along: "x", from: 0.4, to: 0.6 } });

test("two edges along the ranks stay as far apart, wherever their nodes are put", () => {
  const { graph } = drawn(PAIR, RANKED);
  expect(apart(middles(graph))).toBeCloseTo(5, 10);
  putNodes(
    graph,
    new Map([
      ["a", { x: 40, y: 0 }],
      ["b", { x: 340, y: 70 }],
    ]),
  );
  expect(apart(middles(graph))).toBeCloseTo(5, 10);
});

test("two edges along the ranks have places too where their nodes come to stand one over the other", () => {
  const { graph } = drawn(PAIR, RANKED);
  putNodes(graph, new Map([["b", { x: 10, y: 200 }]]));
  for (const { x, y } of middles(graph))
    expect([x, y].every(Number.isFinite)).toBe(true);
});

// From a down to b at a height of 100, to the left of which the line leads by half as much
test.each([
  ["where it is", -20, 30],
  ["dragged to where the line would run", -50, 20],
])("a line that goes round keeps left of its target %s", (_, x, atLeast) => {
  const places = new Map([
    ["a", { x: 0, y: 110 }],
    ["b", { x, y: 10 }],
  ]);
  const round: RunOf = () => ({ line: { round: 0.5 } });
  const { graph } = drawn([PAIR[0]], round, {}, places);
  const [edge] = graph.mapEdges((_, it) => it);
  const [, , corner] = pointsOf(places.get("a")!, places.get("b")!, edge);
  expect(x - corner).toBeGreaterThanOrEqual(atLeast - 1e-9);
});

test("with other styles an edge keeps what is written on it, and two stay apart", () => {
  const edges = [
    { source: "a", target: "b", type: "is_a", label: "is a kind of" },
    { source: "a", target: "b", type: "part_of" },
  ];
  const { graph, styles } = drawn(edges);
  restyle(graph, styles);
  expect(graph.mapEdges((_, { label }) => label)).toEqual([
    "is a kind of",
    "part_of",
  ]);
  expect(apart(middles(graph))).toBeGreaterThan(10);
});

// Layouts that bend some edges say of the others that they bend by nothing
test.each([
  ["by nothing runs straight", 0, 0, 0.001],
  ["by a quarter runs well beside the straight way", 0.25, 20, Infinity],
])("an edge that a layout bends %s", (_, bend, least, most) => {
  const { graph } = drawn([PAIR[0]], () => ({ line: { bend } }));
  // The straight way is from (10, 10) to (110, 110)
  const [far] = middles(graph).map(({ x, y }) => Math.abs(x - y) / Math.SQRT2);
  expect(far).toBeGreaterThanOrEqual(least);
  expect(far).toBeLessThanOrEqual(most);
});
