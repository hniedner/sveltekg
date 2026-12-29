// What the view has its drawing do: its methods, its buttons and what of the props is the drawing's. How that looks:
// site/browser/controls.spec.ts, interaction.spec.ts and png.spec.ts
import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  drawnGraph,
  edges,
  loadingGraph,
  nodes,
  type Methods,
} from "../../test/drawn-graph.ts";
import { GraphView } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test.each([
  ["glides", {}, ["zoom 1", "zoom -1", "glide to c"]],
  [
    "is there at once where the user prefers reduced motion",
    { still: true },
    ["zoom 1 at once", "zoom -1 at once", "jump to c"],
  ],
  [
    "is there at once where the browser draws without a graphics card",
    { slow: true },
    ["zoom 1 at once", "zoom -1 at once", "jump to c"],
  ],
])("the view %s", async (_, on, [closer, further, there]) => {
  const { graph, after } = await drawnGraph({}, on);
  expect(after(() => graph.zoomIn())).toEqual([closer]);
  expect(after(() => graph.zoomOut())).toEqual([further]);
  expect(after(() => graph.flyTo("c"))).toEqual([there]);
});

test.each<[string, (graph: Methods) => void, string[]]>([
  ["two steps closer", (it) => (it.zoomIn(), it.zoomIn()), ["zoom 2"]],
  ["a step and then the whole", (it) => (it.zoomIn(), it.fit()), ["fit"]],
  [
    "the whole and then a step",
    (it) => (it.fit(), it.zoomIn()),
    ["fit", "zoom 1"],
  ],
  ["a node and then the whole", (it) => (it.flyTo("c"), it.fit()), ["fit"]],
  [
    "a step and a node and then a new layout",
    (it) => (it.zoomIn(), it.flyTo("c"), it.relayout()),
    ["show a b c", "fit"],
  ],
])("%s, asked for at once, are done as one", async (_, ask, done) => {
  const { graph, after } = await drawnGraph();
  expect(after(() => ask(graph))).toEqual(done);
});

test("what was asked for is done once, and not again with another change", async () => {
  const { graph, after, since, change } = await drawnGraph();
  after(() => {
    graph.zoomIn();
    graph.flyTo("c");
  });
  await change({ graphStyle: { node: { size: 9 } } });
  expect(since()).toEqual([]);
});

test("relayout() takes a node that was dragged back to its place", async () => {
  const { graph, after, events, spot } = await drawnGraph();
  const before = { ...spot("a")! };
  events().onDragStart(nodes[0], before, () => undefined);
  events().onDrag(nodes[0], { x: 500, y: 600 });
  expect(spot("a")).toEqual({ x: 500, y: 600 });
  after(() => graph.relayout());
  expect(spot("a")).toEqual(before);
});

test("the buttons are named, have an icon each, and zoom in and out and show the whole", async () => {
  const { since } = await drawnGraph();
  since();
  const icons = new Set<string | null>();
  for (const [name, does] of [
    ["Zoom in", "zoom 1"],
    ["Zoom out", "zoom -1"],
    ["Show the whole graph", "fit"],
  ]) {
    const button = screen.getByRole("button", { name });
    await fireEvent.click(button);
    expect([name, since()]).toEqual([name, [does]]);
    const icon = button.querySelector("path")!.getAttribute("d");
    expect(icon).toMatch(/^M\d/);
    icons.add(icon);
  }
  expect(icons.size).toBe(3);
});

test("what is asked for while the drawing is loading is done with it, and moves no focus to the text", async () => {
  const { graph, after, loaded, since } = await loadingGraph();
  after(() => {
    graph.flyTo("c");
    graph.zoomIn();
  });
  await loaded();
  expect(since()).toEqual(["show a b c", "fit", "glide to c", "zoom 1"]);
  expect(document.activeElement).toBe(document.body);
});

test("of what is asked for before there are data, the node is gone to and a zoom is not done", async () => {
  const { graph, after, loaded, since, change } = await loadingGraph({
    nodes: [],
    edges: [],
  });
  after(() => {
    graph.zoomIn();
    graph.flyTo("c");
  });
  await change({ nodes });
  await loaded();
  expect(since()).toEqual(["show a b c", "fit", "glide to c"]);
});

test("nodes can be dragged and the drawing keeps the gestures unless the application says otherwise", async () => {
  const { gestures, change, since } = await drawnGraph();
  expect(gestures()).toEqual(["drawing", true]);
  since();
  await change({ draggable: false });
  expect(gestures()).toEqual(["drawing", false]);
  await change({ gestures: "shared" });
  expect(gestures()).toEqual(["shared", false]);
  expect(since()).toEqual([]);
});

test("the buttons are there unless the application says otherwise", async () => {
  const buttons = () => screen.queryAllByRole("button", { name: "Zoom in" });
  const { change } = await drawnGraph();
  expect(buttons()).toHaveLength(1);
  await change({ controls: false });
  expect(buttons()).toEqual([]);
});

// Null is no value of theirs, but data from elsewhere may have it for nothing said
test.each([undefined, null])(
  "a layout, draggable, gestures and controls that are %s are as if they were left out",
  async (none) => {
    const heard = vi.fn();
    const props = {
      ...{ layout: none, draggable: none },
      ...{ gestures: none, controls: none },
    } as object;
    const { gestures } = await drawnGraph({ ...props, onlayout: heard });
    // Its edges rank, which only auto finds out
    expect(heard.mock.calls).toEqual([["hierarchy"]]);
    expect(gestures()).toEqual(["drawing", true]);
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeTruthy();
  },
);

test.each(["beside", "", 0])(
  "controls that are %j, which is no value of theirs, count as true",
  async (unknown) => {
    await drawnGraph({ controls: unknown } as object);
    expect(screen.getByRole("group", { name: "View" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeTruthy();
  },
);

// A change of the prop that draws anew would lose the user's view. How it looks: site/browser/controls.spec.ts
test('a change of controls to "below" and back has the drawing asked for nothing', async () => {
  const { change, since, made } = await drawnGraph();
  since();
  for (const controls of ["below", true] as const) {
    await change({ controls });
    expect(since()).toEqual([]);
    expect(made()).toBe(1);
    expect(screen.getAllByRole("button", { name: "Zoom in" })).toHaveLength(1);
  }
});

test("the drawing marks the selection and what the spotlight mutes, and follows both", async () => {
  const { marked, change } = await drawnGraph({
    selected: ["a", "c"],
    spotlight: "b",
  });
  expect(marked()).toEqual({
    selected: ["a", "c"],
    muted: ["c"],
    mutedEdges: [1],
  });
  await change({ selected: ["b"], spotlight: undefined });
  expect(marked()).toEqual({ selected: ["b"], muted: [], mutedEdges: [] });
});

const read = async (picture: Promise<Blob>) =>
  JSON.parse(await (await picture).text()) as unknown;

test("a picture that is asked for while the drawing is loading comes with it, as asked and with the places of hidden nodes too", async () => {
  const { graph, loaded } = await loadingGraph({
    showNode: ({ id }) => id !== "b",
  });
  const early = graph.toPng({ whole: true, scale: 3 });
  flushSync();
  await loaded();
  expect(await read(early)).toEqual({
    of: ["a", "b", "c"],
    whole: true,
    scale: 3,
  });
  expect(await read(graph.toPng())).toEqual({ of: ["a", "b", "c"] });
});

test("while the browser has taken the drawing away a picture is refused with that reason, and given once it is back", async () => {
  const { graph, events } = await drawnGraph();
  events().onLost();
  await expect(graph.toPng()).rejects.toThrow(/taken the drawing away/);
  events().onRestored();
  expect(await read(graph.toPng())).toMatchObject({ of: ["a", "b", "c"] });
});

test("where the callback that says what is hidden fails, a picture is refused, and the reason says so", async () => {
  const showNode = () => {
    throw new Error("the application's own");
  };
  const props = { nodes, edges, label: "Anatomy", showNode };
  const { component } = render(GraphView, props);
  const graph = component as unknown as Methods;
  await expect(graph.toPng()).rejects.toThrow(
    /what of the graph is to be hidden/,
  );
});

test("fitNodes() has the nodes in view", async () => {
  const { graph, after } = await drawnGraph();
  expect(after(() => graph.fitNodes(["c", "a"]))).toEqual(["fit a c"]);
});

test("fitNodes() is at once where the user prefers reduced motion", async () => {
  const { graph, after } = await drawnGraph({}, { still: true });
  expect(after(() => graph.fitNodes(["a", "b"]))).toEqual(["fit a b at once"]);
});

test("nodes that are shown and fitted in one task are fitted as they are shown then", async () => {
  const { graph, since, change } = await drawnGraph({
    showNode: ({ id }) => id !== "c",
  });
  since();
  // The props come with the same update as the call
  const changed = change({ showNode: ({ id }) => id !== "a" });
  graph.fitNodes(["a", "c"]);
  await changed;
  flushSync();
  expect(since().slice(-1)).toEqual(["fit c"]);
});

test.each<[string, (graph: Methods) => void, string[]]>([
  ["the whole after it", (it) => (it.fitNodes(["a"]), it.fit()), ["fit"]],
  [
    "a node after it",
    (it) => (it.fitNodes(["a"]), it.flyTo("b")),
    ["glide to b"],
  ],
  ["it after a node", (it) => (it.flyTo("b"), it.fitNodes(["a"])), ["fit a"]],
  [
    "a step closer after it, which is added",
    (it) => (it.zoomIn(), it.fitNodes(["a"]), it.zoomIn()),
    ["fit a", "zoom 1"],
  ],
])("of fitNodes() and %s the last counts", async (_, act, expected) => {
  const { graph, after } = await drawnGraph();
  expect(after(() => act(graph))).toEqual(expected);
});

test("fitNodes() waits for a drawing that is loading", async () => {
  const { graph, after, loaded, since } = await loadingGraph();
  after(() => graph.fitNodes(["a", "c"]));
  await loaded();
  expect(since()).toEqual(["show a b c", "fit", "fit a c"]);
});
