// What of a name is seen where the whole graph is in view: it stands clear of the view's edges and of what lies over it.
import { expect, test } from "vitest";
import { SHAPES, VIEWS } from "../../test/made-up.ts";
import { wholeView } from "../../test/whole-view.ts";
import { frameIn, frameOf, NOTHING, type Parts } from "./names/choice.ts";

const SIDES = { width: 400, height: 300 };
const MIDDLE = { x: 50, y: 20 };
const ZOOM = 2;
// Of a name, and where it stands from its node, y upwards
const NAME = { w: 60, h: 16, dx: 30, dy: 10 };
// In pixels from the top left of the view, as the buttons over it
const COVER = { x: 100, y: 80, width: 80, height: 40 };

// Whether a name is seen whose middle is so many pixels from the top left of the view
function shownAt(x: number, y: number, covers = [COVER]): boolean {
  const node = {
    x: MIDDLE.x + (x - NAME.dx - SIDES.width / 2) / ZOOM,
    y: MIDDLE.y - (y + NAME.dy - SIDES.height / 2) / ZOOM,
  };
  return frameOf(SIDES, MIDDLE, covers).shows(node, NAME, ZOOM);
}

test.each([
  ["in the middle", 250, 180],
  ["near the left edge", 40, 180],
  ["near the right edge", 360, 180],
  ["near the top", 250, 20],
  ["near the bottom", 250, 280],
  ["left of what lies over the view", 60, 100],
  ["right of it", 220, 100],
  ["over it", 140, 62],
  ["under it", 140, 138],
  // Beside it in one direction only
  ["far left of it, under its height", 40, 100],
  ["far under it, within its width", 140, 250],
])("a name %s is seen", (_, x, y) => {
  expect(shownAt(x, y)).toBe(true);
});

test.each([
  ["that runs out on the left", 28, 180],
  ["that runs out on the right", 372, 180],
  ["that runs out at the top", 250, 6],
  ["that runs out at the bottom", 250, 294],
  ["under what lies over the view", 140, 100],
  ["that reaches into it from the left", 80, 100],
  ["that reaches into it from the right", 200, 100],
  ["that reaches into it from above", 140, 76],
  ["that reaches into it from below", 140, 124],
  // One pixel apart from it is as much as on it
  ["that all but touches it on the left", 69, 100],
  ["that all but touches it on the right", 211, 100],
  ["that all but touches it above", 140, 71],
  ["that all but touches it below", 140, 129],
])("a name %s is not seen", (_, x, y) => {
  expect(shownAt(x, y)).toBe(false);
});

// A view of 400 by 300 whose letters are half their size where the graph is whole
const PARTS: Parts = {
  sigma: {
    getGraph: () => {
      throw new Error("not asked for");
    },
    getDimensions: () => SIDES,
    getCamera: () => ({ ratio: 1 }),
  },
  share: () => 1,
  letters: () => 0.5,
  middle: () => ({ x: 0, y: 0 }),
  covers: () => [COVER],
};

// Placed for, with letters of half their size: all of the view is twice as large to them
test.each([
  ["that lies where the cover would be, were it not enlarged", 140, 100, true],
  ["under the cover", 280, 200, false],
  ["at the far side of the view", 700, 500, true],
  ["out of the view", 800, 500, false],
])("where letters are smaller, a name %s is seen: %s", (_, x, y, ...[seen]) => {
  const node = { x: x - SIDES.width, y: SIDES.height - y };
  const name = { w: 60, h: 16, dx: 0, dy: 0 };
  expect(frameIn(PARTS).shows(node, name, 1)).toBe(seen);
});

test("names stand on no pills where nothing says so", () => {
  expect(frameIn(PARTS).isPills).toBe(false);
  expect(frameIn({ ...PARTS, isPills: () => true }).isPills).toBe(true);
});

test("a view whose middle is not known yet hides no name", () => {
  const frame = frameIn({ ...PARTS, middle: () => undefined });
  const name = { w: 60, h: 16, dx: 0, dy: 0 };
  expect(frame.shows({ x: 1e6, y: 1e6 }, name, 1)).toBe(true);
});

test("before any names are chosen no label has free ground anywhere", () => {
  expect(NOTHING.freeFor("a", "Name", 1, 1)).toEqual([]);
});

// Its units are pixels: at 1 the graph is as large as it was laid out
test.each([
  [150, true],
  [151, false],
])(
  "a force layout of %i nodes is drawn smaller to make room for names at its edges: %s",
  (size, isSmaller) => {
    const view = { view: VIEWS.wide, layout: "force" } as const;
    const { scale } = wholeView(SHAPES.dense(size), view);
    if (isSmaller) expect(scale).toBeLessThan(0.99);
    else expect(scale).toBeCloseTo(1, 10);
  },
);
