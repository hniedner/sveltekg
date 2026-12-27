// A colour as a pair `{ light, dark }`, wherever a style takes a colour, as the drawing then paints it. How it looks in
// pixels is for the browser specs.
import { afterEach, expect, test, vi } from "vitest";
import { DARK, LIGHT, pairGraph } from "../../test/pair-stage.ts";
import { styleWith } from "../../test/rules-stage.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const pair = (light: string, dark: string) => ({ light, dark });
const AT = Object.fromEntries(
  ["all", "type", "plain", "rule", "low", "mid", "high", "own"].map((id, x) => [
    id,
    { x: x * 100, y: (x % 2) * 100 },
  ]),
);
const NODES = [
  { id: "all", label: "Heart" },
  { id: "type", label: "Lung", type: "organ" },
  { id: "plain", label: "Aorta", type: "vessel" },
  { id: "rule", label: "Vein", type: "vessel", status: "draft" },
  { id: "low", label: "Arm", count: 0 },
  { id: "mid", label: "Leg", count: 5 },
  { id: "high", label: "Hand", count: 10 },
  { id: "own", label: "Foot" },
];
const nodeStyles = styleWith({
  node: {
    color: pair("#111111", "#eeeeee"),
    borderColor: pair("#222222", "#dddddd"),
    borderWidth: 1,
  },
  nodeTypes: {
    organ: {
      color: pair("#333333", "#cccccc"),
      borderColor: pair("#444444", "#bbbbbb"),
    },
    vessel: { color: "#777777", borderColor: "#888888" },
  },
  nodeRules: [
    { by: "status", values: { draft: { color: pair("#555555", "#aaaaaa") } } },
    {
      by: "count",
      domain: [0, 10],
      range: { color: [pair("#ffffff", "#000000"), "#ff0000"] },
    },
  ],
});
const nodeStyle = ({ id }: { id: string }) =>
  id === "own"
    ? ({
        color: pair("#666666", "#999999"),
        borderColor: pair("#123456", "#654321"),
      } as never)
    : undefined;

test.each([
  [
    "light",
    LIGHT,
    {
      color: {
        ...{ all: "#111111", type: "#333333", plain: "#777777" },
        ...{ rule: "#555555", low: "#ffffff", mid: "#ff8080" },
        ...{ high: "#ff0000", own: "#666666" },
      },
      border: {
        ...{ all: "#222222", type: "#444444", plain: "#888888" },
        ...{ rule: "#888888", low: "#222222", own: "#123456" },
      },
    },
  ],
  [
    "dark",
    DARK,
    {
      color: {
        ...{ all: "#eeeeee", type: "#cccccc", plain: "#777777" },
        ...{ rule: "#aaaaaa", low: "#000000", mid: "#800000" },
        ...{ high: "#ff0000", own: "#999999" },
      },
      border: {
        ...{ all: "#dddddd", type: "#bbbbbb", plain: "#888888" },
        ...{ rule: "#888888", low: "#dddddd", own: "#654321" },
      },
    },
  ],
])(
  "on a %s ground a node has its side of a pair: for all, by type, by rule, on a scale and of its own",
  async (_, ground, expected) => {
    const graph = await pairGraph(
      AT,
      { nodes: NODES, graphStyle: nodeStyles, nodeStyle },
      ground,
    );
    expect(graph.nodes("color")).toEqual(expected.color);
    expect(graph.nodes("borderColor")).toMatchObject(expected.border);
  },
);

const EDGES = [
  { source: "all", target: "type" },
  { source: "all", target: "plain", type: "part_of" },
  { source: "all", target: "rule", type: "part_of", evidence: "weak" },
  { source: "all", target: "low", weight: 5 },
  { source: "all", target: "mid", id: "own" },
  { source: "all", target: "high", type: "is_a" },
] as never[];
const edgeStyles = styleWith({
  edge: { color: pair("#111111", "#eeeeee") },
  edgeTypes: {
    part_of: { color: pair("#333333", "#cccccc") },
    is_a: { color: "#777777" },
  },
  edgeRules: [
    { by: "evidence", values: { weak: { color: pair("#555555", "#aaaaaa") } } },
    {
      by: "weight",
      domain: [0, 10],
      range: { color: ["#ff0000", pair("#ffffff", "#000000")] },
    },
  ],
});
const edgeStyle = (edge: object) =>
  (edge as { id?: string }).id === "own"
    ? ({ color: pair("#666666", "#999999") } as never)
    : undefined;

test.each([
  [
    "light",
    LIGHT,
    ["#111111", "#333333", "#555555", "#ff8080", "#666666", "#777777"],
  ],
  [
    "dark",
    DARK,
    ["#eeeeee", "#cccccc", "#aaaaaa", "#800000", "#999999", "#777777"],
  ],
])(
  "on a %s ground an edge has its side of a pair: for all, by type, by rule, on a scale and of its own",
  async (_, ground, expected) => {
    const graph = await pairGraph(
      AT,
      { nodes: NODES, edges: EDGES, graphStyle: edgeStyles, edgeStyle },
      ground,
    );
    expect(graph.edges()).toEqual(expected);
  },
);

const stateStyles = styleWith({
  states: {
    node: {
      selected: { color: pair("#b91c1c", "#fca5a5") },
      hovered: { borderColor: pair("#14532d", "#86efac") },
      muted: { color: pair("#d4d4d4", "#404040") },
    },
    edge: {
      hovered: { color: pair("#713f12", "#fde047") },
      muted: { color: pair("#e5e5e5", "#262626") },
    },
  },
});

test.each([
  [
    "light",
    LIGHT,
    ["#b91c1c", "#14532d", "#d4d4d4", "#713f12", "#e5e5e5"] as const,
  ],
  [
    "dark",
    DARK,
    ["#fca5a5", "#86efac", "#404040", "#fde047", "#262626"] as const,
  ],
])(
  "on a %s ground each state has its side of a pair",
  async (_, ground, [selected, hovered, muted, onEdge, offEdge]) => {
    const graph = await pairGraph(
      AT,
      {
        nodes: NODES,
        edges: [{ source: "all", target: "type" }],
        graphStyle: stateStyles,
      },
      ground,
    );
    expect([
      graph.nodes("color", { selected: true }).all,
      graph.nodes("borderColor", { pointed: true }).all,
      graph.nodes("color", { muted: true }).all,
      graph.edges({ isHovered: true })[0],
      graph.edges({ muted: true })[0],
    ]).toEqual([selected, hovered, muted, onEdge, offEdge]);
  },
);
