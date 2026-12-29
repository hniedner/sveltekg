// What `hidden` takes out of GraphView: the types of nodes and edges that are not shown. Unclear values are in
// hidden-unclear.test.ts, a server's page in hidden-server.test.ts
import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import HiddenHost from "../../test/HiddenHost.svelte";
import { drawings, drawnGraph } from "../../test/drawn-graph.ts";
import {
  GraphLegend,
  GraphView,
  type GraphEdge,
  type GraphLegendEntry,
  type GraphNode,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LONG = "x".repeat(16_383);
const TYPED = [
  ...["organ", "vessel", 1, "1", null, undefined, "part"],
  ...[["part"], "constructor", "__proto__", LONG],
].map((type, i) => ({ id: `n${i}`, label: `Node ${i}`, type }));
const WAYS = ["organ", "is_a", 1, "1", null, undefined, "constructor"].map(
  (type, i) => ({ source: "n0", target: "n1", label: `e${i}`, type }),
);
const all = { nodes: TYPED as never, edges: WAYS as never };
const IDS = TYPED.map(({ id }) => id);
const LABELS = WAYS.map(({ label }) => label);

type Graph = Awaited<ReturnType<typeof drawnGraph>>;
const nodesOf = (it: Graph) => it.showing()[0].nodes.map(({ id }) => id);
const edgesOf = (it: Graph) => it.showing()[0].edges.map(({ label }) => label);
const without = (ids: string[], gone: string[]) =>
  ids.filter((id) => !gone.includes(id));

test.each<[string, unknown, string[]]>([
  ["a type", ["organ"], ["n0"]],
  ["the types of a Set", new Set(["organ", "vessel"]), ["n0", "n1"]],
  ["the number 1, not the text", [1], ["n2"]],
  ["the text 1, and the number too, as in graphStyle", ["1"], ["n2", "n3"]],
  ["null, and as in a stored list those without a type", [null], ["n4", "n5"]],
  ["undefined, those without a type", [undefined], ["n5"]],
  ["the text null, and null too", ["null"], ["n4"]],
  ["an empty text, and those without a type", [""], ["n5"]],
  ["a text, also in a list", ["part"], ["n6", "n7"]],
  ["a list, by its text", [["part"]], ["n6", "n7"]],
  ["constructor", ["constructor"], ["n8"]],
  ["__proto__", ["__proto__"], ["n9"]],
  ["a text of 16,383 letters", [LONG], ["n10"]],
  ["one beside a text too long for a type", [`${LONG}x`, "organ"], ["n0"]],
  ["one beside a type no node has", ["planet", "organ"], ["n0"]],
])("of nodes, hidden is %s", async (_, node, gone) => {
  const ondataissue = vi.fn();
  const it = await drawnGraph({
    ...all,
    hidden: { node },
    ondataissue,
  } as never);
  expect(nodesOf(it)).toEqual(without(IDS, gone));
  // All ways are between the first two nodes, and the list of node types is not for them
  const ends = gone.includes("n0") || gone.includes("n1");
  expect(edgesOf(it)).toEqual(ends ? [] : LABELS);
  expect(ondataissue).not.toHaveBeenCalled();
});

test.each<[string, unknown, string[]]>([
  ["a type, and no node", ["organ"], ["e0"]],
  ["the types of a Set", new Set(["organ", "is_a"]), ["e0", "e1"]],
  ["the number 1, not the text", [1], ["e2"]],
  ["the text 1, and the number too", ["1"], ["e2", "e3"]],
  ["null, and those without a type", [null], ["e4", "e5"]],
  ["undefined", [undefined], ["e5"]],
  ["a list, by its text", [["is_a"]], ["e1"]],
  ["constructor", ["constructor"], ["e6"]],
])("of edges, hidden is %s", async (_, edge, gone) => {
  const it = await drawnGraph({ ...all, hidden: { edge } } as never);
  expect(edgesOf(it)).toEqual(without(LABELS, gone));
  expect(nodesOf(it)).toEqual(IDS);
});

// Green before the change
test.each<[string, unknown]>([
  ["no hidden", undefined],
  ["null", null],
  ["an empty object", {}],
  ["node and edge of nothing", { node: null, edge: undefined }],
  ["empty lists", { node: [], edge: new Set() }],
  ["types that nothing has", { node: ["planet"], edge: ["planet"] }],
])("%s hides nothing, and no issue is told", async (_, hidden) => {
  const ondataissue = vi.fn();
  const it = await drawnGraph({ ...all, hidden, ondataissue } as never);
  expect(nodesOf(it)).toEqual(IDS);
  expect(edgesOf(it)).toEqual(LABELS);
  expect(ondataissue).not.toHaveBeenCalled();
});

const ANATOMY = {
  nodes: [
    { id: "a", label: "Heart", type: "organ" },
    { id: "b", label: "Chest", type: "region" },
    { id: "c", label: "Lung", type: "organ" },
    { id: "d", label: "Aorta", type: "vessel" },
  ],
  edges: [
    { source: "a", target: "b", type: "part_of", label: "heart in chest" },
    { source: "c", target: "b", type: "part_of", label: "lung in chest" },
    { source: "a", target: "d", type: "feeds", label: "heart to aorta" },
    { source: "d", target: "b", type: "is_in", label: "aorta in chest" },
  ],
};

test("a hidden node is gone with its edges from the drawing, the text and the counts in both names", () => {
  render(GraphView, {
    ...ANATOMY,
    label: "Anatomy",
    hidden: { node: ["organ"] },
  } as never);
  expect(screen.getByText("Graph as text: 2 nodes, 1 edge")).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/Heart|Lung/);
});

test("the drawing is named with the counts of what is shown", async () => {
  await drawnGraph({ ...ANATOMY, hidden: { node: ["organ"] } });
  expect(
    screen.getByRole("img", { name: "Anatomy: 2 nodes, 1 edge" }),
  ).toBeTruthy();
});

test("what hidden hides and what showNode and showEdge hide are all hidden", async () => {
  const it = await drawnGraph({
    ...ANATOMY,
    hidden: { node: ["vessel"], edge: ["is_in"] },
    showNode: ({ id }: GraphNode) => id !== "c",
    showEdge: ({ type }: GraphEdge) => type !== "part_of",
  });
  expect(nodesOf(it)).toEqual(["a", "b"]);
  expect(edgesOf(it)).toEqual([]);
});

test("the other nodes stay where they are, and a hidden one is back at its place", async () => {
  const it = await drawnGraph(ANATOMY);
  const places = () => ["a", "b", "c", "d"].map((id) => it.spot(id));
  const before = places();
  await it.change({ hidden: { node: ["region"] } });
  expect(nodesOf(it)).toEqual(["a", "c", "d"]);
  expect(places()).toEqual([before[0], undefined, before[2], before[3]]);
  await it.change({ hidden: {} });
  expect(places()).toEqual(before);
});

test("another object with the same types, in any order or twice, changes nothing and asks nothing again", async () => {
  const asked = {
    showNode: vi.fn(() => true),
    showEdge: vi.fn(() => true),
    nodeStyle: vi.fn(() => undefined),
    edgeStyle: vi.fn(() => undefined),
    onlayout: vi.fn(),
  };
  const hidden = { node: ["region", "vessel"], edge: ["feeds"] };
  const it = await drawnGraph({ ...ANATOMY, hidden, ...asked });
  expect(nodesOf(it)).toEqual(["a", "c"]);
  const counts = () => Object.values(asked).map((one) => one.mock.calls.length);
  const before = [counts(), it.restyled()];
  it.since();
  for (const same of [
    { node: ["region", "vessel"], edge: ["feeds"] },
    { node: ["vessel", "region", "vessel"], edge: ["feeds", "feeds"] },
    { node: new Set(["vessel", "region"]), edge: new Set(["feeds"]) },
  ])
    await it.change({ hidden: same } as never);
  expect(it.since()).toEqual([]);
  expect([counts(), it.restyled()]).toEqual(before);
  await it.change({ hidden: { node: ["organ"] } });
  expect(it.since()).toContain("show b d");
});

test("a list in the application's state that is changed in place hides and shows at once", async () => {
  const it = await drawings();
  render(HiddenHost);
  await it.loaded();
  const press = (name: string) => fireEvent.click(screen.getByText(name));
  await press("Hide organs");
  expect(nodesOf(it as unknown as Graph)).toEqual(["b", "c"]);
  await press("Hide parts");
  expect(screen.getByText("Graph as text: 2 nodes, 0 edges")).toBeTruthy();
  await press("Show organs");
  expect(nodesOf(it as unknown as Graph)).toEqual(["a", "b", "c"]);
  await press("Show parts");
  expect(screen.getByText("Graph as text: 3 nodes, 2 edges")).toBeTruthy();
});

test("what the legend hands over hides what its entry stands for, also a number", async () => {
  const types = [1, "1", 2];
  const nodes = types.map((type, i) => ({ id: `n${i}`, label: "n", type }));
  const edges = [{ source: "n0", target: "n1", type: 3 }];
  const ontoggle = vi.fn();
  render(GraphLegend, { nodeTypes: types, edgeTypes: [3], ontoggle } as never);
  for (const entry of screen.getAllByRole("button"))
    await fireEvent.click(entry);
  const it = await drawnGraph({ nodes, edges } as never);
  const left = [];
  for (const [{ kind, type }] of ontoggle.mock.calls as [
    { kind: string; type: unknown },
  ][]) {
    await it.change({ hidden: { [kind]: [type] } });
    left.push([nodesOf(it).join(" "), edgesOf(it).length]);
  }
  expect(left).toEqual([
    ["n1 n2", 0],
    ["n2", 0],
    ["n0 n1", 1],
    ["n0 n1 n2", 0],
  ]);
});

test("an entry of the legend's own list, which is that of graphStyle, hides the nodes that have its style", async () => {
  const types = [7, null, undefined, "organ"];
  const nodes = types.map((type, i) => ({ id: `n${i}`, label: "n", type }));
  const square = { shape: "square" } as const;
  const graphStyle = { nodeTypes: { 7: square, null: square, "": square } };
  const ontoggle = vi.fn<(entry: GraphLegendEntry) => void>();
  render(GraphLegend, { graphStyle, ontoggle });
  for (const entry of screen.getAllByRole("button"))
    await fireEvent.click(entry);
  const it = await drawnGraph({ nodes, edges: [], graphStyle } as never);
  const looks = it.styled().nodes.map(({ shape }) => shape);
  expect(looks).toEqual(["square", "square", "square", "circle"]);
  const hidden = { node: ontoggle.mock.calls.map(([{ type }]) => type) };
  await it.change({ hidden });
  expect(nodesOf(it)).toEqual(["n3"]);
});

test("the legend marks as hidden what the graph hides, where a stored list has numbers as texts", () => {
  render(GraphLegend, {
    ...{ nodeTypes: [7, "8", 9], edgeTypes: [7], ontoggle: vi.fn() },
    hidden: { node: ["7", 8], edge: ["7"] },
  } as never);
  const isOn = screen
    .getAllByRole("button")
    .map((entry) => entry.getAttribute("aria-pressed"));
  expect(isOn).toEqual(["false", "true", "true", "false"]);
});

test("as many other types hide other nodes, and an object without a prototype is clear", async () => {
  const it = await drawnGraph({
    ...all,
    hidden: { node: ["organ", "vessel"], edge: ["is_a"] },
  });
  expect(nodesOf(it)).toEqual(without(IDS, ["n0", "n1"]));
  const others = { node: ["organ", "constructor"], edge: ["is_a"] };
  await it.change({
    hidden: Object.assign(Object.create(null) as object, others),
  });
  expect(nodesOf(it)).toEqual(without(IDS, ["n0", "n8"]));
});
