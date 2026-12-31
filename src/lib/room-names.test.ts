// Where a view goes for names that it cannot make room for by drawing the graph smaller, and what still gets room then.
// The room beside a graph in a whole view: room.test.ts.
import { expect, test } from "vitest";
import { endAt } from "../../test/view-stage.ts";
import { middleOf, withRoom, zoomOf, type End } from "./room.js";

type Box = Parameters<typeof withRoom>[0];

const VIEW = { width: 800, height: 600 };
const NAMELESS = { left: 0, right: 0, up: 0, down: 0, from: 0 };
/** Seen whole at 1:1, with letters to scale: it is not drawn smaller for its names */
const atScale = (box: Box, ends: End[]) =>
  withRoom(box, VIEW, () => ends, 1, true);

test.each<[string, Box, End, { x: number; y: number }]>([
  [
    "a name at its right",
    { x: [0, 700], y: [0, 100] },
    { ...NAMELESS, x: 700, y: 50, right: 200 },
    { x: 370, y: 50 },
  ],
  [
    "a name at its left",
    { x: [0, 700], y: [0, 100] },
    { ...NAMELESS, x: 0, y: 50, left: 200 },
    { x: 330, y: 50 },
  ],
  [
    "a name above a graph that just fills the width",
    { x: [0, 740], y: [0, 100] },
    { ...NAMELESS, x: 370, y: 100, up: 600 },
    { x: 370, y: 270 },
  ],
])(
  "a graph to scale that has no room for %s stays at 1:1 and goes towards it, as far as all of the graph stays in view",
  (_, box, name, middle) => {
    const room = atScale(box, [name]);
    expect(zoomOf(room, VIEW)).toBeCloseTo(1, 6);
    expect(middleOf(room)!.x).toBeCloseTo(middle.x, 6);
    expect(middleOf(room)!.y).toBeCloseTo(middle.y, 6);
  },
);

test("a graph to scale that is larger than the view is drawn smaller for a name, as any other", () => {
  const box: Box = { x: [0, 1400], y: [0, 100] };
  const without = zoomOf(atScale(box, []), VIEW);
  const name = { ...NAMELESS, x: 1400, y: 50, right: 200 };
  expect(zoomOf(atScale(box, [name]), VIEW)).toBeLessThan(0.99 * without);
});

test("a graph that may be drawn smaller, but not as small as a name asks for, stays in the middle", () => {
  const box: Box = { x: [0, 100], y: [0, 100] };
  const name = { ...NAMELESS, x: 100, y: 50, right: 2000 };
  const room = withRoom(box, VIEW, () => [name]);
  expect(middleOf(room)!.x).toBeCloseTo(50, 6);
  expect(zoomOf(room, VIEW)).toBeLessThan(0.99 * zoomOf(box, VIEW));
});

test.each([
  [1, 0],
  [1e-6, 0],
  [1, -10_000],
])(
  "a name that reaches beyond the view makes the graph smaller, in units of %d and standing at %d",
  (unit, at) => {
    const view = { width: 240, height: 300 };
    const box: Box = { x: [at, at + 7 * unit], y: [at, at + 3 * unit] };
    const name = endAt({ x: at, y: at + 1.5 * unit }, 220);
    const room = withRoom(box, view, () => [name]);
    expect(zoomOf(room, view) / zoomOf(box, view)).toBeLessThan(0.99);
  },
);

test("where a view has no room for a name that is firm, the other names are still made room for", () => {
  const view = { width: 240, height: 300 };
  const box: Box = { x: [0, 7], y: [0, 3] };
  const firm = { ...endAt({ x: 7, y: 1.5 }, 2000), isFirm: true };
  const other = endAt({ x: 0, y: 1.5 }, 220);
  const room = withRoom(box, view, () => [firm, other]);
  expect(zoomOf(room, view) / zoomOf(box, view)).toBeLessThan(0.99);
});
