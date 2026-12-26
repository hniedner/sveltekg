// Texts that begin with U+0000, the letter by which the package marks its own keys: as an edge's label or as an end of an
// edge without a node they are the application's words like any other, and are never read as a key.
import { render, screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { toGraph } from "./graph.ts";
import {
  GraphView,
  type DataIssue,
  type GraphEdge,
  type GraphNode,
  type LayoutFunction,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const nodes = [
  { id: "a", label: "Heart" },
  { id: "b", label: "Chest" },
];
const edge = (source: unknown, target: unknown, more: object = {}) =>
  ({ source, target, ...more }) as GraphEdge;
/** A text of so many letters in all, U+0000 and `start` among them */
const marked = (letters: number, start = "") =>
  `\u0000${start}`.padEnd(letters, "x");

/** The labels of the edges as the drawing draws them, and what was told of the data */
async function drawn(edges: GraphEdge[]) {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  const it = await drawnGraph({ nodes, edges, ondataissue });
  const [data, styles, places] = it.showing();
  const graph = toGraph(data, styles, places);
  return {
    labels: graph.mapEdges((_, { label }) => label),
    told: ondataissue.mock.calls,
  };
}

// Of a long label the beginning is written, without what is not seen
const CUT = expect.stringMatching(/^x+…$/) as unknown as string;

test.each<[string, string, string]>([
  // Nothing of it is seen, so the edge is called by its type, as with a blank label
  ["U+0000 alone", "\u0000", "part_of"],
  ["U+0000 and x", "\u0000x", "\u0000x"],
  ["U+0000 and words", "\u0000part of", "\u0000part of"],
  ["U+0000 and bfoo", "\u0000bfoo", "\u0000bfoo"],
  ["U+0000 and n1", "\u0000n1", "\u0000n1"],
  ["U+0000 and t1", "\u0000t1", "\u0000t1"],
  ["16,382 letters that begin with U+0000", marked(16_382), CUT],
  ["16,383 letters that begin with U+0000", marked(16_383), CUT],
])(
  "an edge with a label of %s is drawn, and no issue is told",
  async (_, label, as) => {
    const it = await drawn([edge("a", "b", { type: "part_of", label })]);
    expect(it.labels).toEqual([as]);
    expect(it.told).toEqual([]);
  },
);

test.each(["\u0000n1", "\u0000t1"])(
  'edges with the same ends and the labels %j and "1" are both drawn',
  async (label) => {
    const it = await drawn([
      edge("a", "b", { label }),
      edge("a", "b", { label: "1" }),
    ]);
    expect(it.labels).toEqual([label, "1"]);
  },
);

/** The graph as text, with a good edge and one that lacks a node */
async function shown(
  dangling: GraphEdge,
  ondataissue?: (issue: DataIssue) => void,
) {
  const edges = [edge("a", "b"), dangling];
  render(GraphView, {
    ...{ nodes: nodes as GraphNode[], edges, label: "Anatomy", ondataissue },
  });
  const summary = await screen.findByText(/^Graph as text: /);
  return summary.textContent.trim();
}

// What stands for each in the warning: of a long text its beginning, where U+0000 may be left out
const ENDS: [string, string, RegExp][] = [
  ["U+0000 alone", "\u0000", /"\P{L}"/u],
  ["U+0000 and bfoo", "\u0000bfoo", /"\P{L}bfoo"/u],
  ["U+0000 and n1", "\u0000n1", /"\P{L}n1"/u],
  ["16,382 letters from U+0000 on", marked(16_382), /"\P{L}?x+…"/u],
  ["16,383 letters from U+0000 on", marked(16_383), /"\P{L}?x+…"/u],
  ["16,384 letters from U+0000 on", marked(16_384), /"\P{L}?x+…"/u],
  ["16,384 letters from U+0000 n1", marked(16_384, "n1"), /"\P{L}?n1x+…"/u],
  [
    "16,384 letters from U+0000 bfoo",
    marked(16_384, "bfoo"),
    /"\P{L}?bfoox+…"/u,
  ],
];
const AT_EITHER_END = ENDS.flatMap(([name, end, words]) => [
  { name, at: "source", dangling: edge(end, "b"), words },
  { name, at: "target", dangling: edge("a", end), words },
]);

test.each(AT_EITHER_END)(
  "an edge whose $at is $name, without a node, is told as dangling with the application's own edge",
  async ({ dangling }) => {
    const ondataissue = vi.fn<(issue: DataIssue) => void>();
    expect(await shown(dangling, ondataissue)).toBe(
      "Graph as text: 2 nodes, 1 edge",
    );
    expect(ondataissue.mock.calls).toEqual([
      [{ kind: "dangling-edge", edge: dangling }],
    ]);
    const [[issue]] = ondataissue.mock.calls;
    expect((issue as { edge: GraphEdge }).edge).toBe(dangling);
  },
);

test.each(AT_EITHER_END)(
  "an edge whose $at is $name, without a node, is warned of where nobody listens",
  async ({ dangling, words }) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await shown(dangling)).toBe("Graph as text: 2 nodes, 1 edge");
    expect(warn.mock.calls).toEqual([
      [
        expect.stringMatching(/: the edge from .* lacks a node\.$/s),
        { kind: "dangling-edge", edge: dangling },
      ],
    ]);
    expect(warn.mock.calls[0][0]).toMatch(words);
  },
);

test.each<[string, unknown]>([
  ["bigint", 5n],
  ["boolean", true],
  ["object", {}],
])(
  "a warning of an edge from a %s says that it is something of that type",
  async (type, end) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await shown(edge(end, "b"));
    expect(warn.mock.calls.map(([words]) => String(words))).toEqual([
      `SvelteKG: the edge from something of the type ${type} to "b" lacks a node.`,
    ]);
  },
);

test("a layout of the application's own finds its own number in options of which one is null", async () => {
  const layout = vi.fn<LayoutFunction>(() => new Map());
  await drawnGraph({
    ...{ nodes, edges: [edge("a", "b", { type: 1 })], layout },
    layoutOptions: { hierarchyTypes: [1], direction: null } as never,
  });
  expect(layout.mock.lastCall![1]).toStrictEqual({ hierarchyTypes: [1] });
});

test("the application's words for a node are asked for one of type 0 as for one without a type", async () => {
  const typed = [
    { id: "a", label: "Heart", type: "organ" },
    { id: "b", label: "Chest", type: "region" },
    { id: "c", label: "Aorta", type: 0 as unknown as string },
    { id: "d", label: "Vein" },
  ];
  const node = (label: string, type?: string) => `${type}: ${label}`;
  render(GraphView, {
    ...{ nodes: typed, edges: [], label: "Anatomy", messages: { node } },
  });
  await screen.findByText(/^Graph as text: /);
  const titles = [...document.querySelectorAll(".skg-item > bdi")];
  expect(titles.map((one) => one.textContent)).toEqual([
    "organ: Heart",
    "region: Chest",
    "Aorta",
    "Vein",
  ]);
});
