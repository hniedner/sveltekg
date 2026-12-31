// What boxes need is loaded when the data first have one (layout/loaded.ts). Here that fails.
import { screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { coldPage, ticks } from "../../test/held-layouts.ts";
import { styleWith } from "../../test/rules-stage.ts";

afterEach(() => {
  // Of a cold page no other hand takes the graph away
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** What was asked for has come or been refused, however long that takes a busy machine, and is drawn */
async function settled(page: Awaited<ReturnType<typeof coldPage>>) {
  await ticks();
  await vi.dynamicImportSettled();
  await ticks();
  page.flushSync();
}

const props = {
  nodes: [{ id: "a", label: "Heart", type: "organ" }],
  edges: [],
  graphStyle: styleWith({ nodeTypes: { organ: { box: {} } } }),
};

const FAILED = "The graph could not be drawn.";

test("where it cannot be loaded the graph says that it could not be drawn, draws nothing, and the next graph asks again", async () => {
  const page = await coldPage();
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  page.fail("boxes", 1);
  const first = await page.drawnGraph(props);
  await settled(page);
  expect(screen.getByText(FAILED)).toBeTruthy();
  expect(first.since()).not.toContain("show a");
  expect(logged).toHaveBeenCalledTimes(1);
  first.leave();
  const next = await page.drawnGraph(props);
  await settled(page);
  expect(next.since()).toContain("show a");
});

const LUNG = { id: "b", label: "Lung", type: "organ" };
const unboxed = { ...props, graphStyle: styleWith({}) };

test("where it cannot be loaded for a graph that stands, that goes, since its picture is not of the data of now", async () => {
  const page = await coldPage();
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const old = { id: "old", label: "Of before" };
  const graph = await page.drawnGraph({
    ...{ ...unboxed, nodes: [old], onnodeclick: () => {} },
  });
  page.fail("boxes", 1);
  graph.since();
  await graph.change(props);
  await settled(page);
  expect(screen.getByText(FAILED)).toBeTruthy();
  expect(graph.since()).toEqual(["destroy"]);
  await expect(graph.graph.toPng()).rejects.toThrow();
  // The graph as text has what is there now
  expect(screen.getByRole("button", { name: /Heart/ })).toBeTruthy();
  expect(screen.queryByText(/Of before/)).toBeNull();
  expect(logged).toHaveBeenCalledTimes(1);
  // What is no other graph does not ask again
  await graph.change({ selected: ["a"] });
  graph.graph.zoomIn();
  await settled(page);
  expect(screen.getByText(FAILED)).toBeTruthy();
  expect(page.requests("boxes")).toBe(1);
});

type Graph = Awaited<
  ReturnType<Awaited<ReturnType<typeof coldPage>>["drawnGraph"]>
>;

const AGAIN: [string, (graph: Graph) => unknown][] = [
  ["other data", (graph) => graph.change({ nodes: [...props.nodes, LUNG] })],
  ["relayout()", (graph) => graph.graph.relayout()],
  ["another layout", (graph) => graph.change({ layout: "concentric" })],
  ["no box any more", (graph) => graph.change(unboxed)],
];

test.each(
  AGAIN.flatMap(([name, next]) => [
    [name, unboxed, next] as const,
    [`${name}, with no picture before`, undefined, next] as const,
  ]),
)("after a failure the graph is back with %s", async (_, before, next) => {
  const page = await coldPage();
  vi.spyOn(console, "error").mockImplementation(() => {});
  page.fail("boxes", 1);
  const graph = await page.drawnGraph(before ?? props);
  await graph.change(props);
  await settled(page);
  expect(screen.getByText(FAILED)).toBeTruthy();
  graph.since();
  await next(graph);
  page.flushSync();
  await settled(page);
  expect(screen.queryByText(FAILED)).toBeNull();
  // Who reads the text is not disturbed
  expect(document.querySelector("details")!.open).toBe(true);
  expect(graph.since().join()).toContain("show ");
  await expect(graph.graph.toPng()).resolves.toBeInstanceOf(Blob);
});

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

test("while what boxes need is on its way, the spotlight is on the graph that stands", async () => {
  const page = await coldPage();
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
    await settled(page);
  };
  const graph = await page.drawnGraph({ ...unboxed, layout });
  const refuse = async () => {
    page.fail("boxes", 1);
    await graph.change({ graphStyle: props.graphStyle });
    await settled(page);
  };
  return { page, graph, answer, refuse };
}
const ARRANGED = "The graph is being arranged.";

test("where it cannot be loaded for a graph whose first layout has yet to answer, there is no graph, and the answer brings none", async () => {
  const { graph, answer, refuse } = await answering();
  await refuse();
  expect(screen.getByText(FAILED)).toBeTruthy();
  expect(screen.queryByText(ARRANGED)).toBeNull();
  graph.since();
  await answer();
  expect(graph.since()).toEqual([]);
  expect(screen.getByText(FAILED)).toBeTruthy();
});

test("where neither boxes nor `force` can be loaded, a layout that fails as another is asked for has nothing asked for again and again", async () => {
  const page = await coldPage();
  vi.spyOn(console, "error").mockImplementation(() => {});
  let refuse = () => {};
  const layout = () =>
    new Promise<never>((_, no) => (refuse = () => no(new Error("no layout"))));
  const graph = await page.drawnGraph({ ...unboxed, layout });
  // More would be a loop, which so comes to an end
  page.fail("boxes", 50);
  page.fail("force", 50);
  refuse();
  const changed = graph.change({
    ...{ graphStyle: props.graphStyle, layout: "concentric" },
  });
  graph.graph.relayout();
  await changed;
  await settled(page);
  await settled(page);
  expect(page.requests("boxes")).toBeLessThanOrEqual(2);
  expect(page.requests("force")).toBeLessThanOrEqual(2);
});

test("a text that is read where there is no picture stays open, with the focus, while another try is on its way and when it fails", async () => {
  const page = await coldPage();
  vi.spyOn(console, "error").mockImplementation(() => {});
  page.fail("boxes", 2);
  const graph = await page.drawnGraph({ ...props, onnodeclick: () => {} });
  await settled(page);
  const text = document.querySelector("details")!;
  const entry = screen.getByRole("button", { name: /Heart/ });
  entry.focus();
  page.hold("boxes");
  await graph.change({ nodes: [...props.nodes, LUNG] });
  const stands = () => [text.open, document.activeElement === entry];
  expect(stands()).toEqual([true, true]);
  await page.arrive("boxes");
  await settled(page);
  expect(screen.getByText(FAILED)).toBeTruthy();
  expect(stands()).toEqual([true, true]);
});

test("where neither a layout of the application's own nor `force` is to be had, the next try draws once one is", async () => {
  const page = await coldPage();
  vi.spyOn(console, "error").mockImplementation(() => {});
  let isBroken = true;
  const layout = ({ nodes }: { nodes: readonly { id: string }[] }) => {
    if (isBroken) throw new Error("no layout");
    return new Map(nodes.map(({ id }, x) => [id, { x, y: 0 }]));
  };
  page.fail("force", 50);
  const graph = await page.drawnGraph({ ...unboxed, layout });
  await settled(page);
  expect(screen.getByText(FAILED)).toBeTruthy();
  expect(page.requests("force")).toBe(1);
  isBroken = false;
  await graph.change({ nodes: [...props.nodes, LUNG] });
  await settled(page);
  expect(screen.queryByText(FAILED)).toBeNull();
});

const inARow = ({ nodes }: { nodes: readonly { id: string }[] }) =>
  new Map(nodes.map(({ id }, x) => [id, { x, y: 0 }]));

/** A graph with no picture, whose handler answers the failure of its layout at once, and only the first time */
async function answeredAtOnce(answer: (graph: Graph) => unknown) {
  const page = await coldPage();
  vi.spyOn(console, "error").mockImplementation(() => {});
  page.fail("force", 50);
  page.hold("force");
  const state = { isBroken: true, isSlow: false, told: 0 };
  const layout = (asked: Parameters<typeof inARow>[0]) => {
    if (state.isBroken) throw new Error("no layout");
    return state.isSlow ? new Promise<never>(() => {}) : inARow(asked);
  };
  const graph: Graph = await page.drawnGraph({
    ...{ ...unboxed, nodes: TWO, layout },
    ondataissue: () => {
      state.told += 1;
      if (state.told === 1) answer(graph);
    },
  });
  const run = async () => {
    await page.arrive("force");
    await settled(page);
    await settled(page);
  };
  return { page, graph, state, run };
}

const TWO = [...props.nodes, LUNG];
// So many of before are left that a picture of them would stay
const MORE = { nodes: [...TWO, { id: "c", label: "Liver", type: "organ" }] };
type State = Awaited<ReturnType<typeof answeredAtOnce>>["state"];
const ANSWERS: [string, (graph: Graph, state: State) => unknown][] = [
  ["a layout by its name", (graph) => graph.set({ layout: "grid" })],
  ["another function", (graph) => graph.set({ layout: inARow })],
  [
    "relayout(), once its own layout works",
    (graph, state) => {
      state.isBroken = false;
      graph.graph.relayout();
    },
  ],
  [
    "other data, for which its own layout works",
    (graph, state) => {
      state.isBroken = false;
      return graph.set(MORE);
    },
  ],
];

test.each(ANSWERS)(
  "an application that answers the failure of its layout at once with %s has its graph",
  async (_, answer) => {
    const made = await answeredAtOnce((graph) => answer(graph, made.state));
    await made.run();
    expect(made.state.told).toBeGreaterThan(0);
    expect(screen.queryByText(FAILED)).toBeNull();
    await expect(made.graph.graph.toPng()).resolves.toBeInstanceOf(Blob);
  },
);

test("an answer at once with a layout that is yet to be loaded has its graph once that is there, and nothing of before until then", async () => {
  const made = await answeredAtOnce((graph) => graph.set({ layout: "radial" }));
  made.page.hold("radial");
  await made.run();
  expect(made.state.told).toBe(1);
  expect(screen.queryByText(FAILED)).toBeNull();
  made.graph.since();
  await made.page.arrive("radial");
  expect(made.graph.since()).toContain("show a b");
  expect(screen.queryByText(FAILED)).toBeNull();
});

test("a layout that is yet to be loaded, given some time after the failure, has its graph too", async () => {
  const { graph, run, state, page } = await answeredAtOnce(() => {});
  await run();
  expect(screen.getByText(FAILED)).toBeTruthy();
  graph.set({ layout: "hierarchy" });
  await settled(page);
  await settled(page);
  expect(screen.queryByText(FAILED)).toBeNull();
  expect(state.told).toBe(1);
  await expect(graph.graph.toPng()).resolves.toBeInstanceOf(Blob);
});

test("an answer at once with the first box shows nothing of before while what boxes need is on its way", async () => {
  const boxed = {
    ...{ ...MORE, layout: "grid" as const, graphStyle: props.graphStyle },
  };
  const made = await answeredAtOnce((graph) => graph.set(boxed));
  made.page.hold("boxes");
  await made.run();
  expect(made.state.told).toBe(1);
  // The drawing of before is gone, and the one of now has been given nothing yet
  const { length } = made.graph.since().filter((what) => what === "destroy");
  expect([length, made.graph.made()]).toEqual([1, 2]);
  await made.page.arrive("boxes");
  expect(made.graph.since().join()).toContain("show a b c");
  expect(screen.queryByText(FAILED)).toBeNull();
});

test("an answer at once that fails as well shows no picture of nodes that no layout has placed", async () => {
  const made = await answeredAtOnce((graph) => graph.set(MORE));
  await made.run();
  expect(made.state.told).toBeGreaterThan(0);
  expect(screen.getByText(FAILED)).toBeTruthy();
  await expect(made.graph.graph.toPng()).rejects.toThrow();
});

test("while an answer at once takes its time, the graph says so and shows no nodes that no layout has placed", async () => {
  const made = await answeredAtOnce((graph) => {
    Object.assign(made.state, { isBroken: false, isSlow: true });
    graph.set(MORE);
  });
  await made.run();
  expect(made.state.told).toBe(1);
  expect(screen.getByText(ARRANGED)).toBeTruthy();
});
