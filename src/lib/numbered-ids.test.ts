// Ids and types that are numbers, as many databases hand them over. For the application they stay what they are: it gets
// its own objects back, names a node by the number it gave, and reads the number as it is written. 1 and "1" are two.
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { ownButton } from "../../test/text-buttons.ts";
import { written } from "../../test/written.ts";
import {
  findNodes,
  GraphLegend,
  GraphSearch,
  GraphView,
  type GraphEdge,
  type GraphNode,
  type GraphViewProps,
  type LayoutFunction,
  type LayoutOptions,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// The types say texts; unchecked data says otherwise
type Id = number | string;
const node = (id: Id, label = "", type?: Id) =>
  ({ id, label, type }) as unknown as GraphNode;
const edge = (source: Id, target: Id, type?: Id) =>
  ({ source, target, type }) as unknown as GraphEdge;
const ids = (...all: Id[]) => all as string[];

test('1 and "1" are two nodes, with their own edges', async () => {
  const text = await written(
    [node(1, "Number"), node("1", "Text")],
    [edge(1, "1")],
  );
  expect(text.summary).toBe("Graph as text: 2 nodes, 1 edge");
  expect(text.links()).toEqual(["Text", "Number"]);
  expect(text.told()).toEqual([]);
});

test.each<[string, Id, Id]>([
  ["from 1 does not lead from", 1, "1"],
  ['from "1" does not lead from', "1", 1],
])("an edge %s the other", async (_, source, there) => {
  const dangling = edge(source, "b");
  const text = await written(
    [node(there, "One"), node("b", "Other")],
    [dangling],
  );
  expect(text.summary).toBe("Graph as text: 2 nodes, 0 edges");
  const [issue] = text.told() as { kind: string; edge: GraphEdge }[];
  expect(issue.kind).toBe("dangling-edge");
  expect(issue.edge).toBe(dangling);
  expect(issue.edge.source).toBe(source);
});

test("nodes with numbers and texts for ids stay in the order of the data", async () => {
  const all = [30, "a", 1, "1", -2.5, "0", 2];
  const text = await written(all.map((id, i) => node(id, `Node ${i}`)));
  expect(text.titles()).toEqual(all.map((_, i) => `Node ${i}`));
});

test("the first of two nodes with one number as id stays, and the other is told", async () => {
  const second = node(7, "Second");
  const text = await written([node(7, "First"), second]);
  expect(text.titles()).toEqual(["First"]);
  const [issue] = text.told() as { kind: string; node: GraphNode }[];
  expect(issue.kind).toBe("duplicate-node");
  expect(issue.node).toBe(second);
  expect(issue.node.id).toBe(7);
});

// Unlike other numbers, a type 0 is left out of a node's entry, and names no relation
test("a type 0 stands in the text as no type does", async () => {
  const text = await written(
    [node("a", "Heart", 0), node("b", "Aorta", 1)],
    [edge("a", "b", 0)],
  );
  expect(text.titles()).toEqual(["Heart", "Aorta, 1"]);
  expect(text.headings()).toEqual(["to:", "from:"]);
});

// What the page writes of a number
const NUMBERS: [number, string][] = [
  [1, "1"],
  [-1, "-1"],
  [1.5, "1.5"],
  [-2.25, "-2.25"],
  [1e21, "1e+21"],
  [7_000_000_000, "7000000000"],
];

test.each<[number, string]>([...NUMBERS, [0, "0"], [-0, "0"]])(
  "a node with the number %s for its id is found and written as %s, and an edge leads to it",
  async (id, as) => {
    const own = node(id);
    const onchoose = vi.fn();
    render(GraphSearch, { nodes: [own], onchoose });
    await fireEvent.input(screen.getByRole("combobox"), {
      target: { value: as },
    });
    const [option] = screen.getAllByRole("option");
    expect(option.textContent.trim()).toBe(as);
    await fireEvent.click(option);
    expect(onchoose.mock.lastCall![0]).toBe(own);
    const text = await written([own, node("a", "Heart")], [edge("a", id)]);
    expect(text.summary).toBe("Graph as text: 2 nodes, 1 edge");
  },
);

test.each<[number, string]>(NUMBERS)(
  "the number %s for a type is written as %s: of a node, of an edge and in the legend",
  async (type, as) => {
    const text = await written(
      [node("a", "Heart", type), node("b", "Aorta")],
      [edge("a", "b", type)],
    );
    expect(text.titles()).toEqual([`Heart, ${as}`, "Aorta"]);
    expect(text.headings()).toEqual([`${as}:`, `${as}, from:`]);
    const ontoggle = vi.fn();
    render(GraphLegend, { nodeTypes: ids(type), ontoggle });
    const entry = screen.getByRole("button", { name: as });
    await fireEvent.click(entry);
    expect(ontoggle.mock.lastCall![0]).toEqual({ kind: "node", type });
  },
);

test.each<[number, string]>([...NUMBERS, [-0, "0"]])(
  "a warning about the number %s writes it as %s",
  async (id, as) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(GraphView, {
      nodes: [node(id, "First"), node(id, "Second")],
      edges: [edge(id, -3)],
      label: "Anatomy",
    });
    await waitFor(() => expect(warn).toHaveBeenCalledTimes(2));
    const words = warn.mock.calls.map(([one]) => String(one));
    expect(words[0]).toContain(`the node id ${as} is taken`);
    expect(words[1]).toContain(`the edge from ${as} to -3 lacks a node.`);
  },
);

/** What a development build warns of, without the objects beside it */
async function warned(nodes: GraphNode[], edges: GraphEdge[]) {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  await written(nodes, edges, { ondataissue: undefined });
  return warn.mock.calls.map(([words]) => String(words));
}
const TWO_IDS =
  "a number and a text are two different ids, so write it the same way in the nodes and the edges.";

test.each<[string, Id[], Id, Id, string]>([
  [
    "nodes with numbers",
    [1, 2],
    ...(["1", "2"] as const),
    `the edge from "1" to "2" lacks a node. There is a node with the id 1, not "1": ${TWO_IDS}`,
  ],
  [
    "nodes with texts",
    ["1", "2"],
    ...([1, 2] as const),
    `the edge from 1 to 2 lacks a node. There is a node with the id "1", not 1: ${TWO_IDS}`,
  ],
  [
    "one node with a number, where the other end is right",
    ["a", 2],
    ...(["a", "2"] as const),
    `the edge from "a" to "2" lacks a node. There is a node with the id 2, not "2": ${TWO_IDS}`,
  ],
])(
  "an edge that lacks %s, for it has the other form of the id, is warned of with what to do",
  async (_, all, source, target, words) => {
    const said = await warned(
      all.map((id) => node(id)),
      [edge(source, target)],
    );
    expect(said).toEqual([`SvelteKG: ${words}`]);
  },
);

test.each<[string, Id[], Id, string]>([
  ["no node has in any form", [1], 3, "from 1 to 3"],
  ["only looks like a number", [1], "01", 'from 1 to "01"'],
  ["is missing beside both forms of the other", [1, "1"], "x", 'from 1 to "x"'],
  ["is missing beside a node without a number", [1, NaN], "x", 'from 1 to "x"'],
])(
  "of an edge with an end that %s no other form of the id is told",
  async (_, all, target, words) => {
    const said = await warned(
      all.map((id) => node(id)),
      [edge(1, target)],
    );
    expect(said).toEqual([`SvelteKG: the edge ${words} lacks a node.`]);
  },
);

test.each<[string, Id]>([
  ["a number", 1],
  ["a text", "1"],
])("selected with %s marks that node alone", async (_, id) => {
  const nodes = [node(1, "Number"), node("1", "Text")];
  await written(nodes, [], {
    selected: ids(id),
    onnodeclick: () => undefined,
  });
  expect(
    ["Number", "Text"].map((name) =>
      ownButton(name)!.getAttribute("aria-pressed"),
    ),
  ).toEqual([String(id === 1), String(id === "1")]);
});

const THREE = [node(1, "Number", 1), node("1", "Text", "1"), node(2, "Two")];
const WAY = [edge(1, 2)];
const drawn = async (more: Partial<GraphViewProps> = {}) => {
  const it = await drawnGraph({ nodes: THREE, edges: WAY, ...more });
  // What the drawing knows the nodes by, in the order of the data
  const keys = it.shown();
  const placeOf = (key: string) => keys.indexOf(key);
  return { ...it, keys, placeOf };
};

test.each<[string, Id, number, number[]]>([
  ["a number", 1, 0, [1]],
  ["a text", "1", 1, [0, 2]],
])(
  "selected, spotlight and pointedNode with %s mean that node",
  async (_, id, at, muted) => {
    const it = await drawn({
      ...{ selected: ids(id), spotlight: id as string },
      pointedNode: id as string,
    });
    const marks = it.marked();
    expect(marks.selected.map(it.placeOf)).toEqual([at]);
    expect(marks.muted.map(it.placeOf)).toEqual(muted);
    expect(it.placeOf(it.given()!)).toBe(at);
  },
);

test.each<[string, Id[], number[]]>([
  ["a number", [1], [1, 2]],
  ["a number and a text", [1, "1"], [2]],
])(
  "a spotlight on a list with %s mutes all but those nodes",
  async (_, all, muted) => {
    const it = await drawn({ spotlight: all as string[] });
    expect(it.marked().muted.map(it.placeOf)).toEqual(muted);
  },
);

test.each<[string, Id, number]>([
  ["a number", 1, 0],
  ["a text", "1", 1],
])("flyTo() and fitNodes() with %s move to that node", async (_, id, at) => {
  const it = await drawn();
  const to = String(it.keys[at]);
  expect(it.after(() => it.graph.flyTo(id as string))).toEqual([
    `glide to ${to}`,
  ]);
  expect(it.after(() => it.graph.fitNodes(ids(id)))).toEqual([`fit ${to}`]);
});

// Where the drawing has the nodes, in the order of the data
async function places(
  all: readonly Id[],
  types: readonly Id[],
  layout: "radial" | "auto",
  layoutOptions: LayoutOptions,
) {
  const [a, b, c, d] = all;
  const it = await drawnGraph({
    nodes: all.map((id) => node(id, "n")),
    edges: [edge(a, b, types[0]), edge(a, c, types[1]), edge(b, d, types[0])],
    ...{ layout, layoutOptions },
  });
  const found = it.shown().map((key) => it.spot(key));
  it.leave();
  return found;
}

const NUMBERED = [1, 2, 3, 4];
const NAMED = ["a", "b", "c", "d"];

test("center with a number lays out as with the text of another graph that names the same node", async () => {
  const none = await places(NAMED, ["x", "y"], "radial", {});
  const text = await places(NAMED, ["x", "y"], "radial", { center: ["d"] });
  expect(text).not.toEqual(none);
  const number = await places(NUMBERED, [1, 2], "radial", { center: ids(4) });
  expect(number).toEqual(text);
});

test("hierarchyTypes with a number ranks by the edges of that type", async () => {
  const none = await places(NAMED, ["x", "y"], "auto", {});
  const text = await places(NAMED, ["x", "y"], "auto", {
    hierarchyTypes: ["x"],
  });
  expect(text).not.toEqual(none);
  const number = await places(NUMBERED, [1, 2], "auto", {
    hierarchyTypes: ids(1),
  });
  expect(number).toEqual(text);
});

test("a layout of the application's own places the nodes by the numbers and texts it was given", async () => {
  const at = [
    { x: 0, y: 0 },
    { x: 300, y: 40 },
    { x: 80, y: 500 },
  ];
  const layout = vi.fn<LayoutFunction>(
    () =>
      new Map<string, { x: number; y: number }>([
        [1 as unknown as string, at[0]],
        ["1", at[1]],
        [2 as unknown as string, at[2]],
      ]),
  );
  const it = await drawn({ layout });
  expect(it.keys.map((key) => it.spot(key))).toEqual(at);
  // And is given the application's own objects
  const [asked] = layout.mock.lastCall!;
  asked.nodes.forEach((one, i) => expect(one).toBe(THREE[i]));
  asked.edges.forEach((one, i) => expect(one).toBe(WAY[i]));
});

test("the application's functions get its own objects, with the numbers it gave", async () => {
  const own = node(1, "Heart", 3);
  const way = edge(1, 1, 3);
  const heard = {
    showNode: vi.fn(() => true),
    showEdge: vi.fn(() => true),
    nodeStyle: vi.fn(() => undefined),
    edgeStyle: vi.fn(() => undefined),
    onnodeclick: vi.fn(),
    onnodecontextmenu: vi.fn(),
  };
  await written([own], [way], heard);
  await fireEvent.click(ownButton("Heart")!);
  await fireEvent.click(
    screen.getByRole("button", { name: "Actions for Heart" }),
  );
  await drawnGraph({ nodes: [own], edges: [way], ...heard });
  flushSync();
  for (const one of Object.values(heard)) expect(one).toHaveBeenCalled();
  for (const one of [
    heard.showNode,
    heard.nodeStyle,
    heard.onnodeclick,
    heard.onnodecontextmenu,
  ])
    expect((one.mock.lastCall as unknown[])[0]).toBe(own);
  for (const one of [heard.showEdge, heard.edgeStyle])
    expect((one.mock.lastCall as unknown[])[0]).toBe(way);
  expect(findNodes([own], "heart").matches[0]).toBe(own);
  expect([own.id, way.source, way.type]).toEqual([1, 1, 3]);
});

test("words and styles under the key 1, -1 or 1.5 hold for the type that is that number", async () => {
  const types = [1, -1, 1.5];
  const nodes = types.map((type, i) => node(`n${i}`, "n", type));
  const edges = types.map((type) => edge("n0", "n1", type));
  const colors = ["#111111", "#222222", "#333333"];
  const byType = <Of>(of: (color: string) => Of) =>
    Object.fromEntries(types.map((type, i) => [type, of(colors[i])]));
  const words = byType((color) => `words ${color}`);
  const props = {
    typeLabels: { node: words, edge: words },
    graphStyle: {
      nodeTypes: byType((color) => ({ color })),
      edgeTypes: byType((color) => ({ color })),
    },
  };
  // The text first, while there is nothing that draws
  const text = await written(nodes, edges, props);
  expect(text.titles()).toEqual(colors.map((color) => `n, words ${color}`));
  expect(text.headings()).toContain(`words ${colors[2]}:`);
  const it = await drawnGraph({ nodes, edges, ...props });
  const styles = it.styled();
  expect(styles.nodes.map(({ color }) => color)).toEqual(colors);
  expect(styles.edges.map(({ color }) => color)).toEqual(colors);
  render(GraphLegend, { ...props, nodeTypes: ids(...types) });
  const legend = screen.getAllByRole("group", { name: "Legend" })[0];
  for (const color of colors) expect(legend.textContent).toContain(color);
});

// As some databases' drivers give a type
test("a BigInt for a type has its words and styles, is written as its digits, and a legend hands it back", async () => {
  const type = 5n as unknown as string;
  const props = {
    typeLabels: { node: { "5": "Organ" }, edge: { "5": "is part of" } },
    graphStyle: {
      nodeTypes: { "5": { color: "#111111" } },
      edgeTypes: { "5": { color: "#222222" } },
    },
  };
  const nodes = [node("a", "Heart", type), node("b", "Aorta")];
  const edges = [edge("a", "b", type)];
  const text = await written(nodes, edges, props);
  expect(text.titles()).toEqual(["Heart, Organ", "Aorta"]);
  expect(text.headings()).toEqual(["is part of:", "is part of, from:"]);
  const it = await drawnGraph({ nodes, edges, ...props });
  const styles = it.styled();
  expect(styles.nodes[0].color).toBe("#111111");
  expect(styles.edges[0].color).toBe("#222222");
  const ontoggle = vi.fn<(entry: { type: unknown }) => void>();
  render(GraphLegend, { nodeTypes: [type], ontoggle });
  await fireEvent.click(screen.getByRole("button", { name: "5" }));
  expect(ontoggle.mock.lastCall![0]).toEqual({ kind: "node", type: 5n });
});

test.each(["node", "edge"] as const)(
  'in a legend 1 and "1" are two types of %ss, each hidden and toggled by itself',
  async (kind) => {
    const ontoggle = vi.fn<(entry: { type: unknown }) => void>();
    const types = ids(1, "1", 2);
    render(GraphLegend, {
      ...{ nodeTypes: [], edgeTypes: [], [`${kind}Types`]: types },
      ...{ hidden: { [kind]: ids(1) }, ontoggle },
    });
    const entries = screen.getAllByRole("button");
    expect(entries.map((one) => one.getAttribute("aria-pressed"))).toEqual([
      "false",
      "true",
      "true",
    ]);
    for (const entry of entries) await fireEvent.click(entry);
    expect(ontoggle.mock.calls.map(([entry]) => entry.type)).toEqual(types);
  },
);

// Texts that a number could be marked as, inside
const ALIKE = ["\u00001", "\u0000n1", "number:1", "#1", "n1", "n:1", "1 ", "1"];

test("a text that looks like a marked number is its own id and type, and collides with no number", async () => {
  const all: Id[] = [1, ...ALIKE];
  const text = await written(
    all.map((id, i) => node(id, `Node ${i}`)),
    all.slice(1).map((id, i) => edge(all[i], id)),
  );
  expect(text.summary).toBe(
    `Graph as text: ${all.length} nodes, ${all.length - 1} edges`,
  );
  expect(text.told()).toEqual([]);
  const ontoggle = vi.fn<(entry: { type: unknown }) => void>();
  render(GraphLegend, { nodeTypes: ids(...all), ontoggle });
  const entries = document.querySelectorAll(".skg-toggle");
  expect(entries).toHaveLength(all.length);
  for (const entry of entries) await fireEvent.click(entry);
  expect(ontoggle.mock.calls.map(([entry]) => entry.type)).toEqual(all);
});
