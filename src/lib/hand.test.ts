// Which button and which finger hold the view, by what the browser and the drawing library tell of them: while one does,
// what changes waits, and nothing else holds it.
import { fireEvent } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  FAR,
  moved,
  offWhole,
  realGraph,
  SQUARE,
  type Real,
} from "../../test/real-drawing.ts";
import { told } from "../../test/real-pointer.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test.each([
  ["secondary", 2],
  ["middle", 1],
])(
  "while the %s button is held, a node that comes outside is shown all the same",
  async (_, button) => {
    const it = await realGraph(SQUARE);
    it.hold("b", { button });
    await it.change(FAR);
    expect(offWhole(it)).toEqual([]);
  },
);

// A move with a button held that came down beside the drawing, as when a text of the page is selected
function strayDrag(it: Real) {
  for (const x of [100, 300])
    it.sigma.mouse.emit(
      "mousemovebody",
      told("move", { x, y: 100 }, false, { buttons: 1 }),
    );
}

test.each([
  ["before anything was pressed", () => undefined],
  ["after a click", (it: Real) => it.click("b")],
])(
  "a button that came down elsewhere and moves over the drawing %s is no move of the view",
  async (_, first) => {
    const it = await realGraph(SQUARE);
    first(it);
    strayDrag(it);
    await it.change(FAR);
    expect(offWhole(it)).toEqual([]);
  },
);

test.each(["pointerUp", "pointerCancel"] as const)(
  "a mouse button whose release the browser alone tells of, by %s, holds the view no longer",
  async (name) => {
    const it = await realGraph(SQUARE);
    it.hold("b");
    await it.change(FAR);
    await fireEvent[name](window, { pointerType: "mouse" });
    it.settle();
    expect(offWhole(it)).toEqual([]);
  },
);

test.each([
  ["lifted", "pointerUp", "touchEnd"],
  ["taken by the browser", "pointerCancel", "touchCancel"],
] as const)(
  "while one of two fingers stays after the other was %s, nodes that come move nothing; without any the view goes to the whole",
  async (_, pointer, touch) => {
    const it = await realGraph(SQUARE);
    it.hold(undefined, { isFinger: true });
    const before = it.spots();
    await it.change(FAR);
    await fireEvent[pointer](window, { pointerType: "touch" });
    await fireEvent[touch](window, { touches: [{ clientX: 1, clientY: 1 }] });
    it.settle();
    expect(moved(before, it.spots())).toEqual([]);
    await fireEvent[touch](window, { touches: [] });
    it.settle();
    expect(offWhole(it)).toEqual([]);
  },
);

test("a second finger that comes and goes neither lets go of the view for the first nor loses what waits", async () => {
  const it = await realGraph(SQUARE);
  it.hold("b", { isFinger: true });
  await it.change(FAR);
  it.hold(undefined, { isFinger: true });
  await fireEvent.pointerUp(window, { pointerType: "touch" });
  await fireEvent.touchEnd(window, { touches: [{ clientX: 1, clientY: 1 }] });
  it.settle();
  expect(it.glides()).toBe(0);
  await fireEvent.touchEnd(window, { touches: [] });
  it.settle();
  expect(offWhole(it)).toEqual([]);
});

test("a graph that is gone does nothing more when the button that was held on it is let go", async () => {
  const it = await realGraph(SQUARE);
  it.hold("b");
  await it.change(FAR);
  it.leave();
  await fireEvent.pointerUp(window, { pointerType: "mouse" });
  expect(it.glides()).toBe(0);
});
