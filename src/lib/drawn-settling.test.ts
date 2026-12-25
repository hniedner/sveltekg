// What the view says and does while its drawing comes, its nodes are on their way, or the browser takes it away. With a
// real drawing: site/browser/settle.spec.ts, own-layout.spec.ts and graph.spec.ts
import { fireEvent, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import { afterEach, expect, test, vi } from "vitest";
import {
  drawnGraph,
  edges,
  loadingGraph,
  nodes,
} from "../../test/drawn-graph.ts";
import type { LayoutFunction } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ARRANGING = "The graph is being arranged.";
const LOST = /has stopped this drawing/;
const SLOW = /without a graphics card/;

const drawing = () => screen.getByRole("img", { name: /^Anatomy: / });

// What a user meets of it: whether it is busy, the notice that stands for it, and what lies over it
const looks = () => ({
  busy: drawing().getAttribute("aria-busy"),
  notices: [...document.querySelectorAll(".skg-notice")].map((notice) =>
    notice.textContent.trim(),
  ),
  // By this class the stylesheet hides it
  hidden: drawing().classList.contains("skg-arranging"),
  map: screen.queryByRole("img", { name: "Overview of the graph" }) !== null,
});
const SEEN = { busy: "false", notices: [], hidden: false, map: true };
const MOVING = { ...SEEN, busy: "true" };
const BEHIND = {
  busy: "true",
  notices: [ARRANGING],
  hidden: true,
  map: false,
};

test("while a graph settles it is busy and drawn with each frame, and at the end it is at rest", async () => {
  const onlayout = vi.fn();
  const { since, frame, waiting, graph, after, restyled } = await drawnGraph({
    layout: "force",
    onlayout,
  });
  expect(since()).toEqual(["show a b c", "fit"]);
  expect(looks()).toEqual(MOVING);
  expect(onlayout.mock.calls).toEqual([["force"]]);
  frame(16, true);
  expect(since()).toEqual(["place"]);
  expect(looks()).toEqual(MOVING);
  // It is seen, so a zoom is done at once
  expect(after(() => graph.zoomIn())).toEqual(["zoom 1"]);
  expect(looks()).toEqual(MOVING);
  const before = restyled();
  frame();
  expect(since()).toEqual(["place arrived"]);
  expect(looks()).toEqual(SEEN);
  expect([waiting(), restyled() - before]).toEqual([0, 0]);
});

test("where the user prefers reduced motion a graph settles out of sight, and what is asked for meanwhile waits for the end", async () => {
  const { since, frame, waiting, graph, after } = await drawnGraph(
    { layout: "force" },
    { still: true },
  );
  since();
  expect(looks()).toEqual(BEHIND);
  expect(after(() => graph.zoomIn())).toEqual([]);
  expect(after(() => graph.zoomIn())).toEqual([]);
  const told = vi.fn();
  void graph.toPng().then(told);
  frame(16, true);
  // A picture taken by now would be told within a task
  await new Promise((done) => setTimeout(done));
  expect(since()).toEqual([]);
  expect(told).not.toHaveBeenCalled();
  expect(looks()).toEqual(BEHIND);
  frame();
  expect(since()).toEqual(["place arrived at once", "zoom 2 at once"]);
  expect(looks()).toEqual(SEEN);
  expect(waiting()).toBe(0);
  await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(1));
});

test("a graph that is at its places at once is at rest, and asks for no frame", async () => {
  const { waiting } = await drawnGraph();
  expect(looks()).toEqual(SEEN);
  // The one by which the stylesheet gives it its size
  expect(drawing().className).toBe("skg-drawing");
  expect(waiting()).toBe(0);
});

// With the drawn graph's two edges from a: no tree
const closed = [...edges, { source: "b", target: "c", type: "is_a" }];

test.each([
  ["no type of a hierarchy is named", undefined, "force"],
  ["one is", { hierarchyTypes: ["is_a"] }, "hierarchy"],
])(
  "without a layout, where %s, the graph has the one that fits it",
  async (_, layoutOptions, name) => {
    const onlayout = vi.fn();
    await drawnGraph({
      edges: closed,
      layout: undefined,
      layoutOptions,
      onlayout,
    });
    expect(onlayout.mock.calls).toEqual([[name]]);
  },
);

test("without a layout, types of a hierarchy that are named later make the graph one", async () => {
  const onlayout = vi.fn();
  const { change } = await drawnGraph({
    edges: closed,
    layout: undefined,
    onlayout,
  });
  await change({ layoutOptions: { hierarchyTypes: ["is_a"] } });
  expect(onlayout.mock.calls).toEqual([["force"], ["hierarchy"]]);
});

// A layout of the application's own that answers when the test has it answer
function answering() {
  const answers: ((places: ReturnType<LayoutFunction>) => void)[] = [];
  const layout = vi.fn<LayoutFunction>(
    () => new Promise((done) => answers.push(done)),
  );
  return {
    layout,
    answer: async (ids: string): Promise<void> => {
      answers.shift()!(
        new Map(ids.split(" ").map((id, x) => [id, { x: 100 * x, y: 0 }])),
      );
      await new Promise((done) => setTimeout(done));
      flushSync();
    },
  };
}

test("a layout of the application's own is awaited behind the notice; its answer is shown whole, and then what was asked for", async () => {
  const onlayout = vi.fn();
  const { layout, answer } = answering();
  const { since, graph, after, spot } = await drawnGraph({ layout, onlayout });
  expect(looks()).toEqual(BEHIND);
  expect(onlayout).not.toHaveBeenCalled();
  after(() => graph.flyTo("c"));
  after(() => graph.zoomIn());
  await answer("a b c");
  expect(since()).toEqual(["show a b c", "fit", "glide to c", "zoom 1"]);
  expect(spot("c")).toEqual({ x: 200, y: 0 });
  expect(looks()).toEqual(SEEN);
  // It has no name
  expect(onlayout.mock.calls).toEqual([[undefined]]);
});

test("while the answer for a graph that has grown is awaited the graph is busy and stays in sight", async () => {
  const { layout, answer } = answering();
  const { change } = await drawnGraph({ layout });
  await answer("a b c");
  await change({ nodes: [...nodes, { id: "d", label: "Lung" }] });
  expect(looks()).toEqual(MOVING);
});

test("a layout of the application's own is not asked again by a change of the state it reads, nor is anything drawn again", async () => {
  const state = new SvelteMap([["gap", 100]]);
  const layout = vi.fn<LayoutFunction>(
    (graph) =>
      new Map(
        graph.nodes.map(({ id }, x) => [
          id,
          { x: x * state.get("gap")!, y: 0 },
        ]),
      ),
  );
  const { since, after, spot, restyled } = await drawnGraph({ layout });
  expect(since()).toEqual(["show a b c", "fit"]);
  expect(spot("c")).toEqual({ x: 200, y: 0 });
  expect(after(() => state.set("gap", 50))).toEqual([]);
  expect([layout.mock.calls.length, restyled()]).toEqual([1, 0]);
});

test("what of the answer of the application's own layout cannot be used is told", async () => {
  const ondataissue = vi.fn();
  const { answer, layout } = answering();
  await drawnGraph({ layout, ondataissue });
  await answer("a b");
  expect(ondataissue.mock.calls).toEqual([
    [{ kind: "unplaced-node", node: nodes[2] }],
  ]);
});

test("a drawing that the browser takes away says so and rests, and is brought up to date when it is back", async () => {
  const { events, after, frame, graph, change, since, marked } =
    await drawnGraph({ layout: "force" });
  after(() => events().onLost());
  expect(looks()).toEqual({
    ...SEEN,
    notices: [expect.stringMatching(LOST)],
    map: false,
  });
  frame();
  after(() => graph.zoomIn());
  await change({ selected: ["b"] });
  expect(since()).toEqual([]);
  expect(marked().selected).toEqual([]);
  expect(after(() => events().onRestored())).toEqual(["zoom 1"]);
  expect(marked().selected).toEqual(["b"]);
  expect(looks()).toEqual(MOVING);
  frame();
  expect(since()).toEqual(["place arrived"]);
  expect(looks()).toEqual(SEEN);
});

test("the drawing goes with its data, and a new one is shown whole, without the notice of the last", async () => {
  const { events, after, change, since, loaded, made } = await drawnGraph();
  after(() => events().onLost());
  await change({ nodes: [], edges: [] });
  expect(since()).toEqual(["destroy"]);
  await change({ nodes, edges });
  await loaded(2);
  expect(made()).toBe(2);
  expect(since()).toEqual(["show a b c", "fit"]);
  expect(looks()).toEqual(SEEN);
});

test("a graph that is taken off the page ends its drawing", async () => {
  const { since, leave } = await drawnGraph();
  since();
  leave();
  expect(since()).toEqual(["destroy"]);
});

test("a graph that is gone before its drawing is loaded has none made", async () => {
  const { create, leave } = await loadingGraph();
  leave();
  await vi.dynamicImportSettled();
  expect(create).not.toHaveBeenCalled();
});

test("without nodes no drawing is made", async () => {
  const { create } = await loadingGraph({ nodes: [], edges: [] });
  await vi.dynamicImportSettled();
  expect(create).not.toHaveBeenCalled();
});

test("where the browser draws without a graphics card a notice says so beside the drawing", async () => {
  await drawnGraph({}, { slow: true });
  expect(looks()).toEqual({ ...SEEN, notices: [expect.stringMatching(SLOW)] });
});

test("beside a drawing the text is closed until it is asked for", async () => {
  await drawnGraph();
  const summary = screen.getByText(/^Graph as text/);
  const list = () => summary.parentElement!.querySelector("ul");
  expect(list()).toBeNull();
  await fireEvent.click(summary);
  await vi.waitFor(() => expect(list()?.children).toHaveLength(3));
});

test("when the drawing cannot be made, the developer is told of the error, and a picture is refused with that reason", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const fault = new Error("no context");
  const { create, graph } = await loadingGraph();
  create.mockImplementation(() => {
    throw fault;
  });
  await expect(graph.toPng()).rejects.toThrow(/could not be loaded/);
  expect(await screen.findByText("The graph could not be drawn.")).toBeTruthy();
  expect(logged.mock.calls).toEqual([
    [expect.stringContaining("SvelteKG"), fault],
  ]);
});
