// A force layout whose graph is hidden, as by `display: none`: it waits, and goes on when the graph is shown. What a
// size does that comes to rest is in first-size.test.ts. With a real drawing: site/browser/panes.spec.ts
import { screen } from "@testing-library/svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { drawnGraph, edges, nodes } from "../../test/drawn-graph.ts";

beforeEach(() => {
  // A size comes to rest only where a test has the time go by
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Graph = Awaited<ReturnType<typeof drawnGraph>>;

// Drawn, and seen in a size that is at rest
async function settling(still = false) {
  vi.useRealTimers();
  const it = await drawnGraph({ layout: "force" }, { still });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  show(it);
  vi.advanceTimersByTime(1000);
  it.since();
  return it;
}

const show = ({ resize }: Graph) => resize(1280, 720);
const hide = ({ resize }: Graph) => resize(0, 0);
const busy = () =>
  screen.getByRole("img", { name: /^Anatomy: / }).getAttribute("aria-busy");

// So many frames, in each of which a layout gets no further than a step
function steps({ frame, since }: Graph, count = 5): string[] {
  for (let i = 0; i < count; i += 1) frame(16, true);
  return since();
}
// To the end, which it must come to
function toEnd({ frame, since, waiting }: Graph): string[] {
  for (let i = 0; waiting() > 0; i += 1) {
    if (i === 100) throw new Error("the frames do not end");
    frame();
  }
  return since();
}

test("hidden on its way a layout takes no step and nothing is drawn, and shown again it goes on to its end, each time", async () => {
  const it = await settling();
  for (let time = 0; time < 2; time += 1) {
    expect(steps(it, 2)).toEqual(["place", "place"]);
    hide(it);
    // One may have been asked for before
    it.frame(16, true);
    it.since();
    expect(steps(it)).toEqual([]);
    expect(it.waiting()).toBe(0);
    expect(busy()).toBe("true");
    show(it);
  }
  expect(toEnd(it).at(-1)).toBe("place arrived");
  expect(busy()).toBe("false");
});

test("hidden before its first step a layout waits with that", async () => {
  vi.useRealTimers();
  const it = await drawnGraph(
    { layout: "force" },
    { view: { width: 0, height: 0 } },
  );
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  it.since();
  expect(steps(it)).toEqual([]);
  show(it);
  expect(toEnd(it).at(-1)).toBe("place arrived");
});

test("a graph that is taken away while it is hidden is not drawn when its place is shown", async () => {
  const it = await settling();
  hide(it);
  steps(it);
  it.leave();
  it.since();
  show(it);
  expect(it.waiting()).toBe(0);
  expect(steps(it)).toEqual([]);
});

test.each<[string, (it: Graph) => unknown, string]>([
  ["laid out anew", ({ graph }) => graph.relayout(), "a b c"],
  [
    "given other data",
    ({ change }) =>
      change({
        nodes: [...nodes, { id: "d", label: "Blood" }],
        edges: [...edges, { source: "d", target: "a" }],
      }),
    "a b c d",
  ],
])(
  "%s while it is hidden, a graph has one layout that waits, and that goes on when it is shown",
  async (_, act, ids) => {
    const it = await settling();
    hide(it);
    steps(it);
    it.after(() => void act(it));
    vi.advanceTimersByTime(1000);
    await vi.waitFor(() => expect(it.spot(ids.at(-1)!)).toBeDefined());
    it.since();
    expect(steps(it)).toEqual([]);
    show(it);
    // Two at once would each draw in a frame
    expect(steps(it, 2)).toEqual(["place", "place"]);
    expect(toEnd(it).at(-1)).toBe("place arrived");
  },
);

test("a picture that waits for a layout out of sight waits while the graph is hidden, and comes after the end", async () => {
  const it = await settling(true);
  hide(it);
  const told = vi.fn();
  void it.graph.toPng().then(told);
  steps(it);
  await Promise.resolve();
  expect(told).not.toHaveBeenCalled();
  show(it);
  expect(toEnd(it)).toEqual(["place arrived at once"]);
  await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(1));
});

test("a picture that waits is refused once the graph is taken away, also while that is hidden", async () => {
  const it = await settling(true);
  hide(it);
  const picture = it.graph.toPng();
  steps(it);
  it.leave();
  await expect(picture).rejects.toThrow("no longer on the page");
});
