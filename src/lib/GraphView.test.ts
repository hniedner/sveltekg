// What GraphView shows without a drawing: jsdom has no WebGL2. The drawing itself is site/browser/graph.spec.ts.
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { GraphView, type GraphMessages } from "./index.ts";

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
