// What GraphView shows without a drawing: jsdom has no WebGL2. The drawing itself is site/browser/graph.spec.ts.
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  GraphView,
  type DataIssue,
  type GraphEdge,
  type GraphMessages,
  type GraphNode,
  type GraphStyle,
} from "./index.ts";
import EffectHost from "../../test/EffectHost.svelte";
import HidingHost from "../../test/HidingHost.svelte";
import { DEFAULT_MESSAGES } from "./messages.ts";

const nodes = [
  { id: "a", label: "Heart" },
  { id: "b", label: "Organ" },
  { id: "c", label: "Chest" },
];
const edges = [
  { source: "a", target: "b", type: "is_a" },
  { source: "a", target: "c", type: "part_of" },
];

const UNSUPPORTED =
  "This browser cannot draw the graph: WebGL2 is not available.";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const textList = () => document.querySelector("details ul, details ol");

// Each item of a list as its own text, and under it the items of its nested list
type Item = string | [string, Item[]];
function outline(list: Element): Item[] {
  return [...list.children].map((item) => {
    const own = item.cloneNode(true) as Element;
    own.querySelectorAll("ul, ol").forEach((nested) => nested.remove());
    const text = own.textContent.replace(/\s+/g, " ").trim();
    const nested = item.querySelector("ul, ol");
    return nested ? [text, outline(nested)] : text;
  });
}

async function openText(summary: string): Promise<void> {
  await fireEvent.click(screen.getByText(summary));
  await waitFor(() => expect(textList()).not.toBeNull());
}

test("the graph is a group with the name the application gives it", () => {
  render(GraphView, { nodes, edges, label: "Anatomy" });
  expect(screen.getByRole("group", { name: "Anatomy" })).toBeTruthy();
});

test.each([
  [3, 2, "Graph as text: 3 nodes, 2 edges"],
  [2, 1, "Graph as text: 2 nodes, 1 edge"],
  [1, 0, "Graph as text: 1 node, 0 edges"],
])(
  "the text alternative of %i nodes and %i edges is a closed details named by the counts",
  (nodeCount, edgeCount, summary) => {
    render(GraphView, {
      nodes: nodes.slice(0, nodeCount),
      edges: edges.slice(0, edgeCount),
      label: "Anatomy",
    });
    const element = screen.getByText(summary);
    expect(element.tagName).toBe("SUMMARY");
    expect(element.closest("details")?.open).toBe(false);
    expect(textList()).toBeNull();
  },
);

test("opened, the text lists each node and under a source its edges; closed, the list is gone", async () => {
  render(GraphView, {
    nodes,
    edges: [
      { source: "a", target: "b", type: "is_a" },
      { source: "a", target: "c", type: "part_of", label: "lies in" },
      { source: "b", target: "c" },
    ],
    label: "Anatomy",
  });
  await openText("Graph as text: 3 nodes, 3 edges");
  expect(outline(textList()!)).toEqual([
    ["Heart", ["is_a: Organ", "lies in: Chest"]],
    ["Organ", ["Chest"]],
    "Chest",
  ]);
  await fireEvent.click(screen.getByText("Graph as text: 3 nodes, 3 edges"));
  await waitFor(() => expect(textList()).toBeNull());
});

test("names and text count and list what is drawn: the first of two nodes with one id, and no edge without both its nodes", async () => {
  render(GraphView, {
    nodes: [
      { id: "a", label: "First" },
      { id: "a", label: "Second" },
      { id: "b", label: "Organ" },
    ],
    edges: [
      { source: "a", target: "b" },
      { source: "a", target: "missing" },
      { source: "missing", target: "b" },
    ],
    label: "Anatomy",
  });
  await openText("Graph as text: 2 nodes, 1 edge");
  expect(outline(textList()!)).toEqual([["First", ["Organ"]], "Organ"]);
});

test("new nodes and edges replace those in the open text", async () => {
  const { rerender } = render(GraphView, { nodes, edges, label: "Anatomy" });
  await openText("Graph as text: 3 nodes, 2 edges");
  await rerender({
    nodes: [
      { id: "l", label: "Lung" },
      { id: "c", label: "Chest" },
    ],
    edges: [{ source: "l", target: "c", type: "part_of" }],
  });
  await waitFor(() =>
    expect(outline(textList()!)).toEqual([
      ["Lung", ["part_of: Chest"]],
      "Chest",
    ]),
  );
  expect(screen.getByText("Graph as text: 2 nodes, 1 edge")).toBeTruthy();
});

test("the application words the summary of the text alternative", () => {
  const messages: Partial<GraphMessages> = {
    asText: (n, e) => `Als Text: ${n} Knoten, ${e} Kanten`,
  };
  render(GraphView, { nodes, edges, label: "Anatomie", messages });
  expect(screen.getByText("Als Text: 3 Knoten, 2 Kanten").tagName).toBe(
    "SUMMARY",
  );
});

test.each([
  ["the default", undefined, "No graph to show"],
  ["the application's", { empty: "Nothing found" }, "Nothing found"],
])(
  "a graph without nodes shows %s empty message and no text alternative",
  (_, messages, text) => {
    render(GraphView, { nodes: [], edges: [], label: "A", messages });
    expect(screen.getByRole("group").textContent.trim()).toBe(text);
    expect(document.querySelector("details, canvas")).toBeNull();
  },
);

test.each([
  ["the default", undefined, UNSUPPORTED],
  ["the application's", { unsupported: "No drawing here" }, "No drawing here"],
])(
  "without WebGL2, %s notice stands in place of the drawing and the text stays usable",
  async (_, messages, text) => {
    render(GraphView, { nodes, edges, label: "Anatomy", messages });
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(document.querySelector("canvas")).toBeNull();
    await openText("Graph as text: 3 nodes, 2 edges");
    expect(outline(textList()!)).toHaveLength(3);
  },
);

test.each([
  ["the default", undefined, "The graph could not be drawn."],
  ["the application's", { failed: "Try again later" }, "Try again later"],
])(
  "when the drawing cannot start, %s notice stands in its place and the text stays usable",
  async (_, messages, text) => {
    // A browser that says it has WebGL2, whose context then does nothing the drawing library needs
    vi.stubGlobal("WebGL2RenderingContext", class {});
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      getExtension: () => null,
    } as unknown as WebGL2RenderingContext);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    render(GraphView, { nodes, edges, label: "Anatomy", messages });
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(logged).toHaveBeenCalledOnce();
    await openText("Graph as text: 3 nodes, 2 edges");
    expect(outline(textList()!)).toHaveLength(3);
  },
);

// One of each issue: a second node with the id "a", an edge to a node that is not there, and a colour that cannot be
// read in the graph's style, which all three nodes use
function faulty() {
  const duplicate = { id: "a", label: "Second heart" };
  const dangling = { source: "a", target: "missing" };
  const graphStyle: GraphStyle = { node: { color: "var(--brand)" } };
  return {
    props: {
      nodes: [...nodes, duplicate],
      edges: [...edges, dangling],
      label: "Anatomy",
      graphStyle,
    },
    issues: [
      { kind: "duplicate-node", node: duplicate },
      { kind: "dangling-edge", edge: dangling },
      { kind: "unusable-style", field: "color", value: "var(--brand)" },
    ] satisfies DataIssue[],
  };
}

// The notice is there once the component has run its effects
const settled = () => screen.findByText(UNSUPPORTED);

const heard = (ondataissue: { mock: { calls: unknown[][] } }) =>
  ondataissue.mock.calls.map(([issue]) => issue as DataIssue);

test("the application hears of each duplicate node, dangling edge and unreadable colour once, and nothing is warned", async () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  const ondataissue = vi.fn();
  const { props, issues } = faulty();
  render(GraphView, { ...props, ondataissue });
  await settled();
  expect(heard(ondataissue)).toHaveLength(3);
  expect(heard(ondataissue)).toEqual(expect.arrayContaining(issues));
  expect(warned).not.toHaveBeenCalled();
});

test("a change of the data is heard anew; a change of anything else does not repeat what was heard", async () => {
  const ondataissue = vi.fn();
  const { props } = faulty();
  const { rerender } = render(GraphView, { ...props, ondataissue });
  await settled();
  await rerender({ label: "Renamed", messages: { empty: "Nothing" } });
  expect(screen.getByRole("group", { name: "Renamed" })).toBeTruthy();
  expect(heard(ondataissue)).toHaveLength(3);
  await rerender({ graphStyle: { node: { color: "var(--brand)", size: 9 } } });
  expect(heard(ondataissue)).toHaveLength(3);
  await rerender({ graphStyle: { node: { color: "#111111" } } });
  expect(heard(ondataissue)).toHaveLength(3);
  ondataissue.mockClear();
  await rerender({ nodes: [...props.nodes], edges: [...props.edges] });
  expect(heard(ondataissue).map((issue) => issue.kind)).toEqual(
    expect.arrayContaining(["duplicate-node", "dangling-edge"]),
  );
  expect(
    heard(ondataissue).filter((issue) => issue.kind !== "unusable-style"),
  ).toHaveLength(2);
});

test("the style callbacks are not called again when something else changes", async () => {
  const nodeStyle = vi.fn();
  const edgeStyle = vi.fn();
  const props = { nodes, edges, label: "Anatomy", nodeStyle, edgeStyle };
  const { rerender } = render(GraphView, props);
  await settled();
  expect([nodeStyle, edgeStyle].map((it) => it.mock.calls.length)).toEqual([
    3, 2,
  ]);
  await rerender({ label: "Renamed" });
  expect(screen.getByRole("group", { name: "Renamed" })).toBeTruthy();
  expect([nodeStyle, edgeStyle].map((it) => it.mock.calls.length)).toEqual([
    3, 2,
  ]);
});

test("every duplicate is heard, the first node of an id kept", async () => {
  const ondataissue = vi.fn();
  const second = { id: "a", label: "Second" };
  const third = { id: "a", label: "Third" };
  render(GraphView, {
    nodes: [nodes[0], second, third],
    edges: [],
    label: "Anatomy",
    ondataissue,
  });
  await settled();
  expect(heard(ondataissue)).toEqual([
    { kind: "duplicate-node", node: second },
    { kind: "duplicate-node", node: third },
  ]);
});

test("an unreadable colour of a callback or of the labels is heard with where it stands", async () => {
  const ondataissue = vi.fn();
  const graphStyle: GraphStyle = { labelColor: "black" };
  render(GraphView, {
    nodes,
    edges,
    label: "Anatomy",
    graphStyle,
    nodeStyle: (node: GraphNode) =>
      node.id === "b" ? { borderColor: "#12" } : undefined,
    edgeStyle: (edge: GraphEdge) =>
      edge.type === "is_a" ? { color: "red" } : undefined,
    ondataissue,
  });
  await settled();
  expect(heard(ondataissue)).toHaveLength(3);
  expect(heard(ondataissue)).toEqual(
    expect.arrayContaining([
      { kind: "unusable-style", field: "labelColor", value: "black" },
      {
        kind: "unusable-style",
        field: "borderColor",
        value: "#12",
        of: nodes[1],
      },
      { kind: "unusable-style", field: "color", value: "red", of: edges[0] },
    ]),
  );
});

test("without a handler each issue is a warning in development", async () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  render(GraphView, faulty().props);
  await settled();
  expect(warned).toHaveBeenCalledTimes(3);
});

test.each([
  ["with a handler", vi.fn()],
  ["without a handler", undefined],
])(
  "clean data and readable colours raise no issue and no warning, %s",
  async (_, ondataissue) => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const graphStyle: GraphStyle = {
      node: { color: "#123456" },
      edge: { color: "rgb(1, 2, 3)" },
      labelColor: "#000",
    };
    render(GraphView, {
      nodes,
      edges,
      label: "Anatomy",
      graphStyle,
      ondataissue,
    });
    await settled();
    expect(warned).not.toHaveBeenCalled();
    if (ondataissue) expect(ondataissue).not.toHaveBeenCalled();
  },
);

test("relayout() and fit() do nothing while there is no drawing", () => {
  const { component } = render(GraphView, { nodes, edges, label: "Anatomy" });
  expect(screen.getByText(UNSUPPORTED)).toBeTruthy();
  const graph = component as { relayout(): void; fit(): void };
  expect(() => {
    graph.relayout();
    graph.fit();
  }).not.toThrow();
});

test("an application's effect that calls the view's methods runs once", async () => {
  render(EffectHost);
  await settled();
  expect(document.title).toBe("effect ran 1");
});

test.each([
  [
    "showNode leaves out a node and its edges",
    { showNode: (node: GraphNode) => node.id !== "b" },
    "Graph as text: 2 nodes, 1 edge",
    [["Heart", ["part_of: Chest"]], "Chest"],
  ],
  [
    "showEdge leaves out an edge and no node",
    { showEdge: (edge: GraphEdge) => edge.type !== "is_a" },
    "Graph as text: 3 nodes, 1 edge",
    [["Heart", ["part_of: Chest"]], "Organ", "Chest"],
  ],
])("%s, in the text and the counts", async (_, shows, summary, list) => {
  render(GraphView, { nodes, edges, label: "Anatomy", ...shows });
  await openText(summary);
  expect(outline(textList()!)).toEqual(list);
});

test("the text follows the state a predicate reads", async () => {
  render(HidingHost);
  await openText("Graph as text: 3 nodes, 2 edges");
  await fireEvent.click(screen.getByText("Hide the organ"));
  await waitFor(() =>
    expect(outline(textList()!)).toEqual([
      ["Heart", ["part_of: Chest"]],
      "Chest",
    ]),
  );
  expect(screen.getByText("Graph as text: 2 nodes, 1 edge")).toBeTruthy();
  await fireEvent.click(screen.getByText("Show all"));
  await waitFor(() => expect(outline(textList()!)).toHaveLength(3));
  expect(screen.getByText("Graph as text: 3 nodes, 2 edges")).toBeTruthy();
});

test("an unreadable colour of a state is heard once, as one of the graph's style", async () => {
  const ondataissue = vi.fn();
  const graphStyle = {
    states: {
      node: { muted: { color: "red" } },
      edge: { hovered: { color: "var(--hover)" } },
    },
  };
  render(GraphView, {
    nodes,
    edges,
    label: "Anatomy",
    graphStyle,
    ondataissue,
  });
  await settled();
  expect(heard(ondataissue)).toHaveLength(2);
  expect(heard(ondataissue)).toEqual(
    expect.arrayContaining([
      { kind: "unusable-style", field: "color", value: "red" },
      { kind: "unusable-style", field: "color", value: "var(--hover)" },
    ]),
  );
});

test("flyTo() does nothing while there is no drawing", async () => {
  const { component } = render(GraphView, { nodes, edges, label: "Anatomy" });
  await settled();
  const graph = component as unknown as { flyTo(id: string): void };
  expect(() => {
    graph.flyTo("a");
    graph.flyTo("nobody");
  }).not.toThrow();
});

// Shown only over a drawing, which jsdom has not: site/browser/settle.spec.ts
test("there is a default text for the notice that the graph is being arranged", () => {
  expect(DEFAULT_MESSAGES.arranging).toMatch(/arrang/i);
});

interface Zoomed {
  zoomIn(): void;
  zoomOut(): void;
}

test.each([
  ["without WebGL2", { nodes, edges }, UNSUPPORTED],
  ["without data", { nodes: [], edges: [] }, "No graph to show"],
])(
  "%s there are no buttons over a drawing, and zoomIn() and zoomOut() do nothing",
  async (_, graphData, shows) => {
    const { component } = render(GraphView, { ...graphData, label: "Anatomy" });
    expect(await screen.findByText(shows)).toBeTruthy();
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.queryByRole("application")).toBeNull();
    const graph = component as unknown as Zoomed;
    expect(() => {
      graph.zoomIn();
      graph.zoomOut();
    }).not.toThrow();
  },
);

test("when the drawing cannot start there are no buttons over it", async () => {
  vi.stubGlobal("WebGL2RenderingContext", class {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    getExtension: () => null,
  } as unknown as WebGL2RenderingContext);
  vi.spyOn(console, "error").mockImplementation(() => {});
  render(GraphView, { nodes, edges, label: "Anatomy" });
  expect(await screen.findByText("The graph could not be drawn.")).toBeTruthy();
  expect(screen.queryAllByRole("button")).toEqual([]);
  expect(screen.queryByRole("application")).toBeNull();
});

// Shown only over a drawing, which jsdom has not: site/browser/keyboard.spec.ts
test("there are default words for the node button's name and the description of the keys", () => {
  const { keys, node } = DEFAULT_MESSAGES;
  expect(node("Heart", "organ")).toMatch(/Heart.*organ|organ.*Heart/);
  expect(node("Heart", undefined)).toContain("Heart");
  expect(node("Heart", undefined)).not.toMatch(/undefined/);
  // A label may be empty, and a button must still have a name
  expect(node("", undefined)).toMatch(/\S/);
  expect(keys).toMatch(/arrow/i);
});

// Shown only over a drawing, which jsdom has not: site/browser/controls.spec.ts
test("there are default names for the buttons and their group", () => {
  const { controls, zoomIn, zoomOut, showWhole } = DEFAULT_MESSAGES;
  expect([controls, zoomIn, zoomOut, showWhole]).toEqual([
    expect.stringMatching(/\S/),
    expect.stringMatching(/in/i),
    expect.stringMatching(/out/i),
    expect.stringMatching(/whole/i),
  ]);
});

test("where nothing is drawn, no layout is reported", async () => {
  const onlayout = vi.fn();
  render(GraphView, { nodes, edges, label: "Anatomy", onlayout });
  await screen.findByText(UNSUPPORTED);
  expect(onlayout).not.toHaveBeenCalled();
});

test("a graph as text that is open is open again after the data were gone for a moment", async () => {
  const props = { nodes, edges, label: "Anatomy" };
  const { container, rerender } = render(GraphView, props);
  const details = () => container.querySelector("details");
  await fireEvent.click(screen.getByText(/^Graph as text/));
  await waitFor(() => expect(details()?.open).toBe(true));
  await rerender({ ...props, nodes: [], edges: [] });
  expect(details()).toBeNull();
  await rerender(props);
  await waitFor(() => expect(details()?.open).toBe(true));
  expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
});
