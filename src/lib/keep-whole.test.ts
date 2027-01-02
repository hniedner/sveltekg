// A view that shows the whole graph goes on showing it when the data change. With a real drawing:
// site/browser/keep-whole.spec.ts
import { fireEvent } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  around,
  FAR,
  inner,
  moved,
  offWhole,
  realGraph,
  SQUARE,
  VIEW,
  type At,
  type Real,
} from "../../test/real-drawing.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const key = (name: string) =>
  fireEvent.keyDown(document.querySelector(".skg-current")!, { key: name });

test.each<[string, (it: Real) => unknown]>([
  ["the first picture", () => undefined],
  ["fit()", (it) => (it.wheel(0.5), it.act(() => it.graph.fit()))],
  ["relayout()", (it) => (it.wheel(0.5), it.act(() => it.graph.relayout()))],
  [
    "the button for the whole graph",
    async (it) => {
      it.wheel(0.5);
      await fireEvent.click(it.button("Show the whole graph"));
      it.settle();
    },
  ],
  ["the key 0", async (it) => (it.wheel(0.5), await key("0"), it.settle())],
  [
    "a glide to the whole after an earlier change",
    (it) => it.change({ ...SQUARE, early: { x: -900, y: -700 } }),
  ],
  ["a press on a node, which moves nothing", (it) => it.click("b")],
])(
  "after %s, a node that comes beyond the view has the view glide to the whole",
  async (_, start) => {
    const it = await realGraph(SQUARE);
    await start(it);
    const before = it.glides();
    await it.change(FAR);
    expect(it.glides() - before).toBe(1);
    expect(offWhole(it)).toEqual([]);
  },
);

// 1.8 pixels to a unit around 200, in a view of 1000: it ends at 478
test("a node that comes just past the edge of the view has it glide to the whole", async () => {
  const it = await realGraph(SQUARE);
  await it.change({ ...SQUARE, near: { x: 520, y: 150 } });
  expect(offWhole(it)).toEqual([]);
});

test("a node that comes just inside the edge of the view moves nothing", async () => {
  const it = await realGraph(SQUARE);
  const [before, glides] = [it.spots(), it.glides()];
  await it.change({ ...SQUARE, near: { x: 450, y: 150 } });
  expect(moved(before, it.spots())).toEqual([]);
  expect(it.glides()).toBe(glides);
});

test("a graph that shrinks to a tenth of what it was has the view glide to the whole", async () => {
  const it = await realGraph(around(0.1));
  const glides = it.glides();
  await it.change(inner(0.1));
  expect(it.glides() - glides).toBe(1);
  expect(offWhole(it)).toEqual([]);
});

test("a graph that shrinks to seven tenths of what it was moves nothing", async () => {
  const it = await realGraph(around(0.7));
  const [before, glides] = [it.spots(), it.glides()];
  await it.change(inner(0.7));
  expect(moved(before, it.spots())).toEqual([]);
  expect(it.glides()).toBe(glides);
});

test.each([
  ["grows far beyond", SQUARE, FAR],
  ["shrinks to a tenth", around(0.1), inner(0.1)],
])(
  "the glide of a graph that %s begins at what is seen by then",
  async (_, start, end) => {
    const it = await realGraph(start);
    const before = it.spots();
    await it.data(end);
    it.rest();
    expect(it.glides()).toBe(1);
    expect(moved(before, it.spots())).toEqual([]);
    it.settle();
    expect(offWhole(it)).toEqual([]);
  },
);

const chain = (ids: string[]) =>
  ids.slice(1).map((source, i) => ({ source, target: ids[i] }));
const named = (count: number): At =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`n${i}`, { x: 0, y: 0 }]),
  );

test.each(["concentric", "grid", "hierarchy", "radial"] as const)(
  "a graph in the layout %s that grows is seen whole",
  async (layout) => {
    const [few, many] = [named(4), named(60)];
    const edges = (at: At) => ({ edges: chain(Object.keys(at)) });
    const it = await realGraph(few, { layout, ...edges(few) });
    await it.change(many, edges(many));
    expect(offWhole(it)).toEqual([]);
  },
);

// What a layout of the application's own answers later
function later() {
  let answer = () => {};
  const layout = ({ nodes }: { nodes: readonly { id: string }[] }) => {
    const places = new Map(nodes.map(({ id }) => [id, FAR[id]]));
    return new Promise<typeof places>((resolve) => {
      answer = () => resolve(places);
    });
  };
  return { layout, answer: () => answer() };
}

test.each([
  ["", {}],
  [", with reduced motion", { still: true }],
])(
  "while the answer of an own layout is awaited the view stays, and the whole is seen once it is there%s",
  async (_, on) => {
    const { layout, answer } = later();
    const it = await realGraph(SQUARE, { layout }, on);
    answer();
    // Its own places, where c is above a: until then the nodes stand in a grid
    await vi.waitFor(() => {
      it.settle();
      expect(it.spots().c.y).toBeLessThan(it.spots().a.y);
    });
    const before = it.seen();
    await it.change(FAR, { edges: [{ source: "d", target: "far" }] });
    expect(it.seen()).toEqual(before);
    answer();
    await vi.waitFor(() => {
      it.settle();
      expect(it.seen()).not.toEqual(before);
    });
    expect(offWhole(it)).toEqual([]);
  },
);

test("a graph that shrinks to one node has it in the middle", async () => {
  const it = await realGraph(FAR);
  await it.change({ a: SQUARE.a });
  expect(it.spots().a.x).toBeCloseTo(VIEW.width / 2, 0);
  expect(it.spots().a.y).toBeCloseTo(VIEW.height / 2, 0);
});

test("a view that is dragged while the nodes glide stays there", async () => {
  const it = await realGraph(SQUARE);
  await it.data(FAR);
  it.frame();
  it.drag(120, 60);
  const [before, glides] = [it.spots(), it.glides()];
  it.settle();
  expect(moved(before, it.spots())).toEqual([]);
  expect(it.glides()).toBe(glides);
});

test.each([
  ["reduced motion", { still: true }],
  ["a browser that draws in software", { slow: true }],
])("with %s the view jumps to the whole", async (_, on) => {
  const it = await realGraph(SQUARE, {}, on);
  await it.change(FAR);
  expect(it.glides()).toBe(0);
  expect(offWhole(it)).toEqual([]);
});

const MORE = { ...FAR, further: { x: -2500, y: -1800 } };

test("two changes one right after the other make one glide, to the whole of both", async () => {
  const it = await realGraph(SQUARE);
  const glides = it.glides();
  await it.data(FAR);
  it.frame();
  await it.change(MORE);
  expect(it.glides() - glides).toBe(1);
  expect(offWhole(it)).toEqual([]);
});

test("a change while the view glides to the whole ends at the whole of both", async () => {
  const it = await realGraph(SQUARE);
  await it.data(FAR);
  it.rest();
  // The glide has not arrived
  await it.change(MORE);
  expect(offWhole(it)).toEqual([]);
});

test("a force layout that goes on settling has the view glide once, to the whole of where it ends", async () => {
  const start = ["a", "b", "c", "d"];
  const added = Array.from({ length: 40 }, (_, i) => `n${i}`);
  const at = (ids: string[]) =>
    Object.fromEntries(ids.map((id) => [id, { x: 0, y: 0 }]));
  const it = await realGraph(at(start), {
    layout: "force",
    edges: chain(start),
  });
  const glides = it.glides();
  const all = [...start, ...added];
  await it.change(at(all), { edges: chain(all) });
  expect(it.glides() - glides).toBe(1);
  expect(offWhole(it)).toEqual([]);
});

// The view's size is at rest after 150 ms
function timed() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  return (it: Real, width: number, height: number) => {
    it.resize(width, height);
    vi.advanceTimersByTime(1000);
    it.settle();
  };
}

test("while the drawing has no size a change moves nothing", async () => {
  const it = await realGraph(SQUARE);
  const size = timed();
  size(it, 0, 0);
  const [before, glides] = [it.seen(), it.glides()];
  await it.change(FAR);
  expect(it.seen()).toEqual(before);
  expect(it.glides()).toBe(glides);
});

test("what changed while the drawing had no size is shown whole when it has one again", async () => {
  const it = await realGraph(SQUARE);
  const size = timed();
  size(it, 0, 0);
  await it.change(FAR);
  size(it, VIEW.width, VIEW.height);
  expect(offWhole(it)).toEqual([]);
});

test("while the drawing is taken away a change moves nothing", async () => {
  const it = await realGraph(SQUARE);
  it.lose();
  const [before, glides] = [it.seen(), it.glides()];
  await it.change(FAR);
  expect(it.seen()).toEqual(before);
  expect(it.glides()).toBe(glides);
});

test("what changed while the drawing was taken away is shown whole when it is back", async () => {
  const it = await realGraph(SQUARE);
  it.lose();
  await it.change(FAR);
  it.restore();
  expect(offWhole(it)).toEqual([]);
});

test.each<[string, (it: Real) => void]>([
  ["the view went to another node", (it) => it.act(() => it.graph.flyTo("b"))],
  [
    "the user came closer elsewhere",
    (it) => (it.wheel(0.3), it.drag(300, 200)),
  ],
])(
  "a graph that shrinks to one node after %s has it in the middle",
  async (_, look) => {
    const it = await realGraph(SQUARE, { layout: "grid" });
    look(it);
    await it.change({ c: SQUARE.c });
    expect(it.spots().c.x).toBeCloseTo(VIEW.width / 2, 0);
    expect(it.spots().c.y).toBeCloseTo(VIEW.height / 2, 0);
  },
);

test("a click of a hand that is not quite still leaves its node where it is", async () => {
  const it = await realGraph(SQUARE);
  const before = it.spots();
  const held = it.hold("b");
  held.move(1, 0);
  held.move(3, 1);
  held.up();
  it.settle();
  expect(it.spots()).toEqual(before);
});
