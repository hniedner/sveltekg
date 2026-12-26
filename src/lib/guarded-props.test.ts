// What else comes from outside is guarded too: what a style function answers, the graph's style, the words, the layout's
// options. One odd part counts as not given and leaves the rest. Lists are in guarded-lists.test.ts.
import { fireEvent, render } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { throwsAt } from "../../test/odd-records.ts";
import {
  GraphLayoutChooser,
  GraphLegend,
  GraphSearch,
  GraphView,
  type DataIssue,
  type LayoutFunction,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NODES = [
  { id: "a", label: "Heart", type: "organ" },
  { id: "b", label: "Aorta", type: "vessel" },
];
const EDGES = [{ source: "a", target: "b", type: "part_of" }];
const GRAPH = { nodes: NODES, edges: EDGES, label: "Anatomy" };

const told = () => vi.fn<(issue: DataIssue) => void>();
const heard = (ondataissue: ReturnType<typeof told>) =>
  ondataissue.mock.calls.map(([issue]) => issue);
const page = () => document.body.textContent.replace(/\s+/g, " ").trim();
const legendOf = (container: Element) =>
  [...container.querySelectorAll(".skg-entry")].map((entry) =>
    entry.textContent.trim(),
  );

test.each(["nodeStyle", "edgeStyle"])(
  "where what %s answers throws when it is read, the next lower style stands, and it is told",
  async (callback) => {
    const error = new Error("not yet");
    const answer = () =>
      Object.defineProperty({}, "color", {
        enumerable: true,
        get() {
          throw error;
        },
      });
    const ondataissue = told();
    const graphStyle = {
      node: { color: "#111111" },
      edge: { color: "#222222" },
    };
    const drawn = drawnGraph({
      ...{ ...GRAPH, graphStyle, ondataissue },
      [callback]: answer,
    });
    await expect(drawn).resolves.toBeDefined();
    const { nodes, edges } = (await drawn).styled();
    expect([nodes[0].color, edges[0].color]).toEqual(["#111111", "#222222"]);
    const issues = heard(ondataissue);
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues)
      expect(issue).toEqual({
        kind: "failed-style",
        of: expect.anything() as unknown,
        error,
      });
  },
);

const WIDE = { size: 21, color: "#111111" };
const RED = { color: "#222222" };

// The part that throws, what the style is but for it, and the colour and size of the first node then
const STYLES: [string, object, string, string, number][] = [
  [
    "a field of a style",
    { node: throwsAt(WIDE, "color"), nodeTypes: { vessel: RED } },
    "color",
    "#2563eb",
    21,
  ],
  [
    "nodeTypes",
    throwsAt({ node: WIDE, nodeTypes: {} }, "nodeTypes"),
    "nodeTypes",
    "#111111",
    21,
  ],
  [
    "a type in nodeTypes",
    { node: WIDE, nodeTypes: throwsAt({ organ: RED }, "organ") },
    "organ",
    "#111111",
    21,
  ],
  [
    "states",
    throwsAt({ node: WIDE, states: {} }, "states"),
    "states",
    "#111111",
    21,
  ],
];

test.each(STYLES)(
  "where %s of graphStyle throws, that part counts as not given, and it is told by its name",
  async (_, graphStyle, field, color, size) => {
    const ondataissue = told();
    const drawn = drawnGraph({ ...GRAPH, graphStyle, ondataissue });
    await expect(drawn).resolves.toBeDefined();
    const [first] = (await drawn).styled().nodes;
    expect([first.color, first.size]).toEqual([color, size]);
    expect(heard(ondataissue)).toEqual([
      { kind: "unusable-style", field, value: expect.any(Error) as Error },
    ]);
  },
);

test.each(STYLES)(
  "where %s of graphStyle throws, the legend is there",
  (_, graphStyle) => {
    let container: Element | undefined;
    expect(() => {
      ({ container } = render(GraphLegend, {
        graphStyle,
        nodeTypes: ["organ", "vessel"],
      }));
    }).not.toThrow();
    expect(legendOf(container!)).toEqual(["organ", "vessel"]);
  },
);

const WORDS = { node: { organ: "Organ" }, edge: { part_of: "part of" } };

test.each<[string, object]>([
  ["node", throwsAt(WORDS, "node")],
  ["edge", throwsAt(WORDS, "edge")],
  ["a node type", { ...WORDS, node: throwsAt(WORDS.node, "organ") }],
  ["an edge type", { ...WORDS, edge: throwsAt(WORDS.edge, "part_of") }],
])(
  "where %s of typeLabels throws, the type itself is written",
  async (part, typeLabels) => {
    expect(() =>
      render(GraphView, { ...GRAPH, typeLabels, onnodeclick: () => {} }),
    ).not.toThrow();
    await fireEvent.click(document.querySelector("summary")!);
    const ofNode = part.includes("node");
    expect(page()).toContain(ofNode ? "Heart, organ" : "Heart, Organ");
    expect(page()).toContain(ofNode ? "part of:" : "part_of:");
  },
);

test.each(["node", "edge"] as const)(
  "where the words for the %s types throw, the legend writes the types",
  (kind) => {
    let container: Element | undefined;
    expect(() => {
      ({ container } = render(GraphLegend, {
        nodeTypes: ["organ"],
        edgeTypes: ["part_of"],
        typeLabels: throwsAt(WORDS, kind),
      }));
    }).not.toThrow();
    expect(legendOf(container!)).toEqual(
      kind === "node" ? ["organ", "part of"] : ["Organ", "part_of"],
    );
  },
);

const nothing = () => undefined;

test.each<[string, () => { container: Element }, string]>([
  [
    "GraphView",
    () =>
      render(GraphView, {
        ...GRAPH,
        messages: throwsAt({ asText: () => "" }, "asText"),
      }),
    "Graph as text: 2 nodes, 1 edge",
  ],
  [
    "GraphSearch",
    () =>
      render(GraphSearch, {
        nodes: NODES,
        onchoose: nothing,
        messages: throwsAt({ label: "Suche" }, "label"),
      }),
    "Find a node",
  ],
  [
    "GraphLegend",
    () =>
      render(GraphLegend, {
        nodeTypes: ["organ"],
        messages: throwsAt({ nodes: "Knoten" }, "nodes"),
      }),
    "Nodes",
  ],
  [
    "GraphLayoutChooser",
    () =>
      render(GraphLayoutChooser, {
        layouts: ["grid"],
        layout: "grid",
        onchoose: nothing,
        messages: throwsAt({ label: "Anordnung" }, "label"),
      }),
    "Layout",
  ],
  [
    "GraphLayoutChooser's names",
    () =>
      render(GraphLayoutChooser, {
        layouts: ["grid"],
        layout: "grid",
        onchoose: nothing,
        messages: { names: throwsAt({ grid: "Raster" }, "grid") },
      }),
    "Grid",
  ],
])(
  "where a word in the messages of %s throws, the package's own stands",
  (_, show, word) => {
    let container: Element | undefined;
    expect(() => ({ container } = show())).not.toThrow();
    expect(container!.textContent).toContain(word);
  },
);

test.each(["direction", "center", "hierarchyTypes"])(
  "a layout option %s that throws is as not given",
  async (field) => {
    const given = { direction: "LR", center: ["a"], hierarchyTypes: ["is_a"] };
    const others = Object.fromEntries(
      Object.entries(given).filter(([name]) => name !== field),
    );
    const asked: object[] = [];
    const layout: LayoutFunction = ({ nodes }, options) => {
      asked.push({ ...options });
      return new Map(nodes.map(({ id }, i) => [id, { x: 100 * i, y: 0 }]));
    };
    const layoutOptions = throwsAt(given, field) as never;
    const drawn = drawnGraph({ layout, layoutOptions });
    await expect(drawn).resolves.toBeDefined();
    expect(asked[0]).toStrictEqual(others);
  },
);
