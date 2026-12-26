// Types as unchecked data has them: null, as an empty database column gives, and lists, objects and dates. Words,
// styles, a legend and the layouts take each as the application's own value.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { written } from "../../test/written.ts";
import {
  GraphLegend,
  type GraphEdge,
  type GraphNode,
  type GraphViewMessages,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// The types say texts; unchecked data says otherwise
const node = (id: string, label: string, type?: unknown) =>
  ({ id, label, type }) as GraphNode;
const edge = (source: string, target: string, type?: unknown) =>
  ({ source, target, type }) as GraphEdge;

// Each beside the text of the same, which is another type
const ODD: [string, unknown, string][] = [
  ["null", null, "null"],
  ["undefined", undefined, "undefined"],
  ['["L"]', ["L"], "L"],
  ["[5]", [5], "5"],
  ["[1, 2]", [1, 2], "1,2"],
  ["[]", [], ""],
];

test.each(
  (["node", "edge"] as const).flatMap((kind) =>
    ODD.map(([name, type, text]) => [kind, name, type, text] as const),
  ),
)(
  "in a legend the %s type %s reads as hidden when what ontoggle handed over is",
  async (kind, _, type, text) => {
    const ontoggle = vi.fn<(entry: { type: unknown }) => void>();
    const props = {
      ...{ nodeTypes: [], edgeTypes: [], ontoggle },
      [`${kind}Types`]: [type, text] as string[],
    };
    const view = render(GraphLegend, props);
    const pressed = () =>
      screen
        .getAllByRole("button")
        .map((entry) => entry.getAttribute("aria-pressed"));
    expect(pressed()).toEqual(["true", "true"]);
    await fireEvent.click(screen.getAllByRole("button")[0]);
    const handed = ontoggle.mock.lastCall![0].type;
    expect(handed).toBe(type);
    await view.rerender({ ...props, hidden: { [kind]: [handed as string] } });
    expect(pressed()).toEqual(["false", "true"]);
  },
);

// One node with a label, one without, and one that has no type; an edge of type null and one without a type
const NODES = [
  node("a", "Heart", null),
  node("b", "", null),
  node("c", "Aorta"),
];
const EDGES = [edge("a", "b", null), edge("c", "a")];
const WORDS = { node: { null: "Unclassified" }, edge: { null: "touches" } };

function spies() {
  return {
    node: vi.fn<GraphViewMessages["node"]>((label) => label || "No label"),
    leaving: vi.fn<GraphViewMessages["leaving"]>(() => "out"),
    arriving: vi.fn<GraphViewMessages["arriving"]>(() => "in"),
  };
}

test("words under the name null are those of the type null, in the graph as text", async () => {
  const text = await written(NODES, EDGES, { typeLabels: WORDS });
  expect(text.titles()).toEqual([
    "Heart",
    "Node without a label, Unclassified",
    "Aorta",
  ]);
  expect(text.headings()).toEqual([
    "touches:",
    "from:",
    "touches, from:",
    "to:",
  ]);
  expect(text.told()).toEqual([]);
});

test("a type null without words says nothing in the graph as text", async () => {
  const text = await written(NODES, EDGES);
  expect(text.titles()).toEqual(["Heart", "Node without a label", "Aorta"]);
  expect(text.headings()).toEqual(["to:", "from:", "from:", "to:"]);
  expect(document.body.textContent).not.toContain("null");
  expect(text.told()).toEqual([]);
});

test("the application's messages get the words under the name null", async () => {
  const messages = spies();
  await written(NODES, EDGES, { typeLabels: WORDS, messages });
  expect(messages.node.mock.calls).toContainEqual(["", "Unclassified"]);
  expect(messages.leaving.mock.calls).toContainEqual(["touches"]);
  expect(messages.arriving.mock.calls).toContainEqual(["touches"]);
});

test("without words for it the application's message for a node gets null as its type", async () => {
  const messages = spies();
  await written(NODES, EDGES, { messages });
  expect(messages.node.mock.calls).toContainEqual(["", null]);
});

test("the style under the name null is that of the nodes and edges whose type is null", async () => {
  const styleOf = (color: string) => ({ color });
  const it = await drawnGraph({
    ...{ nodes: NODES, edges: EDGES },
    graphStyle: {
      nodeTypes: { null: styleOf("#111111"), "": styleOf("#333333") },
      edgeTypes: { null: styleOf("#222222"), "": styleOf("#444444") },
    },
  });
  const { nodes, edges } = it.styled();
  expect(nodes.map(({ color }) => color)).toEqual([
    "#111111",
    "#111111",
    "#333333",
  ]);
  expect(edges.map(({ color }) => color)).toEqual(["#222222", "#444444"]);
});

test('the style under the name "" is that of the nodes and edges without a type, and of no others', async () => {
  const own = { color: "#123456" };
  const it = await drawnGraph({
    nodes: [node("a", "Heart"), node("b", "Aorta", "vessel")],
    edges: [edge("a", "b"), edge("b", "a", "joins")],
    graphStyle: { nodeTypes: { "": own }, edgeTypes: { "": own } },
  });
  const { nodes, edges } = it.styled();
  for (const [bare, typed] of [nodes, edges]) {
    expect(bare.color).toBe(own.color);
    expect(typed.color).not.toBe(own.color);
  }
});

// Where a hierarchy has the nodes, whose first and third edge are of this type and whose second has none
async function places(type: unknown, hierarchyTypes: unknown[]) {
  const it = await drawnGraph({
    nodes: ["a", "b", "c", "d"].map((id) => node(id, "n")),
    edges: [edge("a", "b", type), edge("c", "a"), edge("b", "d", type)],
    layout: "hierarchy",
    layoutOptions: { hierarchyTypes: hierarchyTypes as string[] },
  });
  const found = it.shown().map((key) => it.spot(key));
  it.leave();
  return found;
}

test.each<[string, unknown]>([
  ["null", null],
  ["a list", ["part", "of"]],
  ["an object", { toString: () => "part of" }],
  ["a date", new Date(0)],
])(
  "hierarchyTypes with %s ranks the edges of that type as with a text",
  async (_, type) => {
    const text = await places("t", ["t"]);
    expect(await places("t", ["other"])).not.toEqual(text);
    expect(await places(type, [type])).toEqual(text);
  },
);
