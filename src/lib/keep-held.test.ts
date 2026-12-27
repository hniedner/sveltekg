// A button or a finger on a drawing that shows the whole graph: a press is not a move of the view, and what changes
// while it is held does not take the drawing away from under it.
import { afterEach, expect, test, vi } from "vitest";
import {
  FAR,
  moved,
  offWhole,
  outside,
  realGraph,
  SQUARE,
  VIEW,
  type Real,
} from "../../test/real-drawing.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const MORE = { ...FAR, further: { x: -2500, y: -1800 } };

function doubleClick(it: Real) {
  it.hold("b").up();
  it.hold("b", { second: true }).up();
}

test.each([
  ["a press on a node", (it: Real) => it.hold("b").up()],
  ["a press beside the graph", (it: Real) => it.hold().up()],
  ["a double click on a node", doubleClick],
])(
  "%s while the view glides to the whole leaves it to arrive there, and later changes are followed",
  async (_, press) => {
    // The application listens, so that the drawing library does not zoom by a double click
    const it = await realGraph(SQUARE, { onnodedblclick: () => undefined });
    await it.data(FAR);
    it.rest();
    // It has set out and not arrived
    expect([it.glides(), outside(it)]).toEqual([1, ["far"]]);
    press(it);
    it.settle();
    expect(outside(it)).toEqual([]);
    await it.change(MORE);
    expect(offWhole(it)).toEqual([]);
  },
);

// Up to 10 pixels make a click (STILL in pointer.ts)
test.each([
  ["on a node", "b", [[6, 4]]],
  [
    "on a node, to and fro",
    "b",
    [
      [3, 0],
      [-3, 2],
      [2, -2],
      [0, 0],
    ],
  ],
  ["on a node, by just 10 pixels", "b", [[10, 0]]],
  ["beside the graph", undefined, [[6, 4]]],
  ["beside the graph, by just 10 pixels", undefined, [[0, 10]]],
])(
  "after a press %s with a pointer that is not quite still, a node that comes outside is shown",
  async (_, id, path) => {
    const it = await realGraph(SQUARE);
    const held = it.hold(id);
    for (const [dx, dy] of path) held.move(dx, dy);
    held.up();
    it.settle();
    await it.change(FAR);
    expect(offWhole(it)).toEqual([]);
  },
);

test.each([
  ["on a node", "b"],
  ["beside the graph", undefined],
])(
  "after a press %s with a finger that is not quite still, a node that comes outside is shown",
  async (_, id) => {
    const it = await realGraph(SQUARE);
    const held = it.hold(id, { isFinger: true });
    held.move(6, 4);
    held.up();
    it.settle();
    await it.change(FAR);
    expect(offWhole(it)).toEqual([]);
  },
);

test.each([
  ["on a node", "b"],
  ["beside the graph", undefined],
])(
  "after a drag of 11 pixels %s, a node that comes outside moves nothing",
  async (_, id) => {
    const it = await realGraph(SQUARE);
    const held = it.hold(id);
    held.move(11, 0);
    held.up();
    it.settle();
    const [before, glides] = [it.spots(), it.glides()];
    await it.change(FAR);
    expect(moved(before, it.spots())).toEqual([]);
    expect(it.glides()).toBe(glides);
  },
);

const HELD = [
  ["a button on a node", "b", false],
  ["a button beside the graph", undefined, false],
  ["a finger on a node", "b", true],
  ["a finger beside the graph", undefined, true],
] as const;

test.each(HELD)(
  "while %s is held, nodes that come move nothing; let go, the view goes to the whole",
  async (_, id, isFinger) => {
    const it = await realGraph(SQUARE);
    const held = it.hold(id, { isFinger });
    const before = it.spots();
    await it.change(FAR);
    expect(it.glides()).toBe(0);
    expect(moved(before, it.spots())).toEqual([]);
    held.up();
    it.settle();
    expect(offWhole(it)).toEqual([]);
  },
);

// The view's size is at rest after 150 ms
function resize(it: Real, width: number, height: number) {
  it.resize(width, height);
  vi.advanceTimersByTime(1000);
  it.settle();
}

test.each([
  ["the view", "after", undefined],
  ["the view", "before", undefined],
  ["a node", "after", "b"],
  ["a node", "before", "b"],
])(
  "a drag of %s under a held button, %s the nodes came, makes the view the user's",
  async (_, when, id) => {
    const it = await realGraph(SQUARE);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const held = it.hold(id);
    const drag = () => held.move(60, 40);
    if (when === "before") drag();
    await it.change(FAR);
    if (when === "after") drag();
    const [seen, glides] = [it.seen(), it.glides()];
    held.up();
    it.settle();
    expect([it.seen(), it.glides()]).toEqual([seen, glides]);
    resize(it, VIEW.width - 300, VIEW.height);
    expect([it.seen(), it.glides()]).toEqual([seen, glides]);
  },
);

// Sigma tells that another button than the first came down, and not that it was let go
test.each([
  ["a secondary click", 2, 0],
  ["a secondary click and a way to the menu's item", 2, 60],
  ["a middle click and a way beside it", 1, 60],
])(
  "%s is no move of the view: a node that comes outside is shown",
  async (_, button, way) => {
    const it = await realGraph(SQUARE);
    const held = it.hold("b", { button });
    held.up();
    if (way > 0) held.move(way, 0);
    it.settle();
    await it.change(FAR);
    expect(offWhole(it)).toEqual([]);
  },
);

test("a secondary click while the view glides to the whole leaves it on its way", async () => {
  const it = await realGraph(SQUARE);
  await it.data(FAR);
  it.rest();
  it.hold("b", { button: 2 }).up();
  it.settle();
  expect(outside(it)).toEqual([]);
});

test("after a pinch and a press on the button for the whole graph, nodes that come are shown", async () => {
  const it = await realGraph(SQUARE);
  it.pinch();
  it.act(() => it.graph.fit());
  await it.change(FAR);
  expect(offWhole(it)).toEqual([]);
});

// Where the browser has not told that a button was let go, as outside of the window
test("a pointer that moves without a button holds nothing", async () => {
  const it = await realGraph(SQUARE);
  const held = it.hold();
  await it.change(FAR);
  expect(it.glides()).toBe(0);
  held.hover(5, 0);
  it.settle();
  expect(offWhole(it)).toEqual([]);
});

test("a view that is shown whole during a drag is the user's once they drag on", async () => {
  const it = await realGraph(SQUARE);
  const held = it.hold();
  held.move(40, 0);
  it.act(() => it.graph.fit());
  held.move(240, 160);
  held.up();
  it.settle();
  const before = it.spots();
  await it.change(FAR);
  expect(moved(before, it.spots())).toEqual([]);
});

test("a node that was hidden when it came is in view once it is shown", async () => {
  const it = await realGraph(SQUARE);
  await it.change(FAR, { showNode: ({ id }) => id !== "far" });
  await it.show(() => true);
  expect(offWhole(it)).toEqual([]);
});

test("a change while the view glides to the whole, which keeps all in what it glides to, does not have it set out anew", async () => {
  const it = await realGraph(SQUARE);
  await it.data(FAR);
  it.rest();
  await it.data({ ...FAR, more: { x: 100, y: 100 } });
  it.rest();
  expect(it.glides()).toBe(1);
});
