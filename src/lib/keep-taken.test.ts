// What a change of data or of what is hidden leaves alone: a view that the user has taken, and hiding.
import { fireEvent } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  around,
  FAR,
  inner,
  moved,
  realGraph,
  SQUARE,
  type Real,
} from "../../test/real-drawing.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function key(it: Real, name: string, shiftKey = false) {
  const current = document.querySelector(".skg-current")!;
  await fireEvent.keyDown(current, { key: name, shiftKey });
  it.settle();
}
const press = async (it: Real, name: string) => {
  await fireEvent.click(it.button(name));
  it.settle();
};
async function onMap(it: Real) {
  const map = it.map();
  map.setPointerCapture = () => undefined;
  map.hasPointerCapture = () => true;
  await fireEvent.pointerDown(map, {
    ...{ button: 0, isPrimary: true, pointerId: 1 },
    ...{ clientX: 100, clientY: 100 },
  });
  it.settle();
}

const TAKES: [string, (it: Real) => unknown][] = [
  ["a drag", (it) => it.drag(120, 60)],
  ["the wheel", (it) => it.wheel(0.8)],
  ["a pinch", (it) => it.pinch()],
  ["a double click beside the graph", (it) => it.doubleClick()],
  ["zoomIn()", (it) => it.act(() => it.graph.zoomIn())],
  ["zoomOut()", (it) => it.act(() => it.graph.zoomOut())],
  ["the button to zoom in", (it) => press(it, "Zoom in")],
  ["the button to zoom out", (it) => press(it, "Zoom out")],
  ["the key +", (it) => key(it, "+")],
  ["the key -", (it) => key(it, "-")],
  ["Shift with an arrow key", (it) => key(it, "ArrowRight", true)],
  ["flyTo()", (it) => it.act(() => it.graph.flyTo("b"))],
  ["fitNodes()", (it) => it.act(() => it.graph.fitNodes(["a", "b"]))],
  ["a press on the overview map", onMap],
];

test.each(TAKES)(
  "after %s a node that comes far outside moves nothing",
  async (_, take) => {
    const it = await realGraph(SQUARE);
    const whole = it.seen();
    await take(it);
    // It has moved the view, or this would prove nothing
    expect(it.seen()).not.toEqual(whole);
    const [before, glides] = [it.spots(), it.glides()];
    await it.change(FAR);
    expect(moved(before, it.spots())).toEqual([]);
    expect(it.glides()).toBe(glides);
  },
);

test("after a node was dragged, one that comes far outside moves nothing: the user has put it there on the screen", async () => {
  const it = await realGraph(SQUARE);
  it.dragNode("b", -60, 40);
  const [before, glides] = [it.spots(), it.glides()];
  await it.change(FAR);
  expect(moved(before, it.spots())).toEqual([]);
  expect(it.glides()).toBe(glides);
});

test("after the wheel a graph that shrinks to a tenth moves nothing", async () => {
  const it = await realGraph(around(0.1));
  it.wheel(0.8);
  const [before, glides] = [it.spots(), it.glides()];
  await it.change(inner(0.1));
  expect(moved(before, it.spots())).toEqual([]);
  expect(it.glides()).toBe(glides);
});

test("hiding all but a small part of the graph, and showing it again, moves nothing", async () => {
  const it = await realGraph(around(0.1));
  const [before, glides] = [it.spots(), it.glides()];
  await it.show(({ id }) => id.startsWith("inner"));
  expect(Object.keys(it.spots())).toHaveLength(4);
  expect(moved(before, it.spots())).toEqual([]);
  await it.show(() => true);
  expect(moved(before, it.spots())).toEqual([]);
  expect(it.glides()).toBe(glides);
});
