// What a view that shows the whole graph does after a change of it: with another size of the drawing, and while a layout
// of the application's own has not answered.
import { afterEach, expect, test, vi } from "vitest";
import {
  offWhole,
  outside,
  realGraph,
  SQUARE,
} from "../../test/real-drawing.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("after a change that moved nothing, a smaller drawing that loses a node from sight has the view show the whole", async () => {
  const it = await realGraph(SQUARE);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const before = it.spots();
  await it.change({ ...SQUARE, near: { x: 450, y: 150 } });
  expect(it.spots()).toMatchObject(before);
  const smaller = { width: 700, height: 600 };
  it.resize(smaller.width, smaller.height);
  vi.advanceTimersByTime(1000);
  it.settle();
  expect(outside(it, smaller)).toEqual([]);
  expect(offWhole(it)).toEqual([]);
});

// So many nodes that no edge joins: until the answer the package puts them, and some of them beyond what is in view
const NEW = Array.from({ length: 60 }, (_, i) => `n${i}`);
const GROWN = {
  ...SQUARE,
  ...Object.fromEntries(NEW.map((id, i) => [id, { x: 40 * i, y: 900 }])),
};

// What a layout of the application's own answers later
function later() {
  let answer = () => {};
  const layout = ({ nodes }: { nodes: readonly { id: string }[] }) => {
    const places = new Map(nodes.map(({ id }) => [id, GROWN[id]]));
    return new Promise<typeof places>((resolve) => {
      answer = () => resolve(places);
    });
  };
  return { layout, answer: () => answer() };
}

test("with reduced motion the view stays while an own layout has not answered, though newcomers are out of sight until then", async () => {
  const { layout, answer } = later();
  const it = await realGraph(SQUARE, { layout }, { still: true });
  answer();
  // Its own places, where c is above a: until then the nodes stand in a grid
  await vi.waitFor(() => {
    it.settle();
    expect(it.spots().c.y).toBeLessThan(it.spots().a.y);
  });
  const before = it.seen();
  await it.change(GROWN);
  expect(it.seen()).toEqual(before);
  // Or this would prove nothing
  expect(outside(it)).not.toEqual([]);
  answer();
  await vi.waitFor(() => {
    it.settle();
    expect(it.seen()).not.toEqual(before);
  });
  expect(offWhole(it)).toEqual([]);
});
