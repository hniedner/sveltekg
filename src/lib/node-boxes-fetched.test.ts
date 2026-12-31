// What boxes need is loaded when the data first have one (layout/loaded.ts). Here that fails.
import { screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { coldPage, ticks } from "../../test/held-layouts.ts";
import { styleWith } from "../../test/rules-stage.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const props = {
  nodes: [{ id: "a", label: "Heart", type: "organ" }],
  edges: [],
  graphStyle: styleWith({ nodeTypes: { organ: { box: {} } } }),
};

type Graph = Awaited<
  ReturnType<Awaited<ReturnType<typeof coldPage>>["drawnGraph"]>
>;

test("where it cannot be loaded the graph says that it could not be drawn, draws nothing, and the next graph asks again", async () => {
  const page = await coldPage();
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  page.fail("boxes", 1);
  const first = await page.drawnGraph(props);
  await ticks();
  page.flushSync();
  expect(screen.getByText("The graph could not be drawn.")).toBeTruthy();
  expect(first.since()).not.toContain("show a");
  expect(logged).toHaveBeenCalledTimes(1);
  first.leave();
  const next = await page.drawnGraph(props);
  await ticks();
  page.flushSync();
  expect(next.since()).toContain("show a");
});

const unboxed = { ...props, graphStyle: styleWith({}) };

test.each<[string, (graph: Graph) => unknown]>([
  [
    "change",
    (graph) =>
      graph.change({ nodes: [...props.nodes, { id: "b", label: "Lung" }] }),
  ],
  ["relayout()", (graph) => graph.graph.relayout()],
  ["layout", (graph) => graph.change({ layout: "concentric" })],
])(
  "where it cannot be loaded for a graph that stands, that stays, and the next %s asks again",
  async (_, next) => {
    const page = await coldPage();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const graph = await page.drawnGraph(unboxed);
    page.fail("boxes", 1);
    graph.since();
    await graph.change({ graphStyle: props.graphStyle });
    await ticks();
    page.flushSync();
    expect(screen.queryByText("The graph could not be drawn.")).toBeNull();
    expect(graph.since()).toEqual([]);
    expect(logged).toHaveBeenCalledTimes(1);
    await next(graph);
    await ticks();
    page.flushSync();
    expect(page.requests("boxes")).toBe(2);
    expect(graph.since().join()).toMatch(/show |place /);
  },
);

test("a graph that is gone while what boxes need is on its way draws nothing and says nothing", async () => {
  const page = await coldPage();
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  page.hold("boxes");
  const graph = await page.drawnGraph(props);
  graph.since();
  graph.leave();
  await page.arrive("boxes");
  expect(graph.since()).toEqual(["destroy"]);
  expect(logged).not.toHaveBeenCalled();
});

test("once it is refused, what is asked of the view is done on the graph that stands, and the file is not asked for again", async () => {
  const page = await coldPage();
  vi.spyOn(console, "error").mockImplementation(() => {});
  const nodes = [...props.nodes, { id: "b", label: "Lung" }];
  const graph = await page.drawnGraph({ ...unboxed, nodes });
  page.fail("boxes", 1);
  await graph.change({ graphStyle: props.graphStyle });
  await ticks();
  page.flushSync();
  graph.since();
  const { graph: view } = graph;
  const asks = [
    () => view.zoomIn(),
    () => view.fit(),
    () => view.flyTo("b"),
    () => view.fitNodes(["a"]),
  ];
  for (const ask of asks) {
    ask();
    page.flushSync();
    await ticks();
    page.flushSync();
  }
  expect(graph.since()).toEqual(["zoom 1", "fit", "glide to b", "fit a"]);
  expect(page.requests("boxes")).toBe(1);
});

test("while what boxes need is on its way, and where it cannot be loaded, the spotlight is on the graph that stands", async () => {
  const page = await coldPage();
  vi.spyOn(console, "error").mockImplementation(() => {});
  const nodes = ["a", "b", "c"].map((id) => ({ id, label: id }));
  const edges = [
    { source: "a", target: "b" },
    { source: "b", target: "c" },
  ];
  const graph = await page.drawnGraph({
    ...{ nodes, edges, spotlight: "a", graphStyle: styleWith({}) },
  });
  expect(graph.marked().mutedEdges).toEqual([1]);
  page.hold("boxes");
  page.fail("boxes", 1);
  await graph.change({
    nodes: [...props.nodes.map((node) => ({ ...node, id: "new" })), ...nodes],
    edges: [...edges].reverse(),
    graphStyle: props.graphStyle,
  });
  const marked = { selected: [], muted: ["c"], mutedEdges: [1] };
  expect(graph.marked()).toEqual(marked);
  // What the application says meanwhile counts for it too
  await graph.change({ selected: ["b", "new"] });
  expect(graph.marked()).toEqual({ ...marked, selected: ["b"] });
  await page.arrive("boxes");
  expect(graph.marked()).toEqual({ ...marked, selected: ["b"] });
});

// The answers of a layout that takes its time, given by hand
async function answering() {
  const page = await coldPage();
  vi.spyOn(console, "error").mockImplementation(() => {});
  type Places = Map<string, { x: number; y: number }>;
  const answers: ((places: Places) => void)[] = [];
  const layout = () => new Promise<Places>((done) => void answers.push(done));
  const answer = async () => {
    answers.at(-1)!(new Map([["a", { x: 0, y: 0 }]]));
    await ticks();
    page.flushSync();
  };
  const graph = await page.drawnGraph({ ...unboxed, layout });
  const refuse = async () => {
    page.fail("boxes", 1);
    await graph.change({ graphStyle: props.graphStyle });
    await ticks();
    page.flushSync();
  };
  return { page, graph, answer, refuse };
}
const ARRANGED = "The graph is being arranged.";

test("where it cannot be loaded for a graph whose first layout has yet to answer, the graph comes as it was before, and another layout is drawn too", async () => {
  const { page, graph, answer, refuse } = await answering();
  await refuse();
  expect(screen.getByText(ARRANGED)).toBeTruthy();
  await answer();
  expect(screen.queryByText(ARRANGED)).toBeNull();
  expect(screen.queryByText("The graph could not be drawn.")).toBeNull();
  graph.since();
  await graph.change({ graphStyle: unboxed.graphStyle, layout: "grid" });
  await ticks();
  page.flushSync();
  expect(graph.since().join()).toMatch(/show |place /);
});

test("where it cannot be loaded while a graph is laid out anew, the graph comes back with the answer", async () => {
  const { page, graph, answer, refuse } = await answering();
  await answer();
  graph.graph.relayout();
  page.flushSync();
  await refuse();
  expect(screen.getByText(ARRANGED)).toBeTruthy();
  await answer();
  expect(screen.queryByText(ARRANGED)).toBeNull();
  expect(screen.queryByText("The graph could not be drawn.")).toBeNull();
});
