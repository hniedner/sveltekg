// What a click on a line is to the application, by the rules that hold for a node. With a real pointer:
// site/browser/chosen.spec.ts
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { cleared } from "../../test/edge-stage.ts";
import type { Under } from "./drawing-types.ts";

afterEach(cleared);

const EDGE = { source: "a", target: "b", label: "binds" };

const mouse = (init: MouseEventInit = {}) =>
  new MouseEvent("mousedown", {
    ...{ clientX: 7, clientY: 8, cancelable: true },
    ...init,
  });
// As much of a touch as is read of it: jsdom makes none
const finger = () =>
  ({
    touches: [{ clientX: 7, clientY: 8 }],
    changedTouches: [{ clientX: 7, clientY: 8 }],
  }) as unknown as TouchEvent;

/** A graph whose application listens to clicks, and what the drawing tells of a press on a line */
async function pressed() {
  const on = {
    onedgeclick: vi.fn(),
    onnodeclick: vi.fn(),
    onbackgroundclick: vi.fn(),
  };
  const events = (await drawnGraph(on)).events();
  const press = (
    event: MouseEvent | TouchEvent = mouse(),
    under: Under = { edge: EDGE },
  ) => events.onPress(under, event, false);
  return { on, events, press };
}

test.each([
  ["a click", mouse, false],
  ["a click with Shift", () => mouse({ shiftKey: true }), true],
  ["a tap", finger, false],
])(
  "%s on a line hands out the edge, and is no click on a node or beside them",
  async (_, made, additive) => {
    const { on, events, press } = await pressed();
    const event = made();
    press(event);
    events.onClick(event);
    expect(on.onedgeclick.mock.calls).toHaveLength(1);
    expect(on.onedgeclick.mock.calls[0][0]).toBe(EDGE);
    expect(on.onedgeclick.mock.calls[0][1]).toEqual({ additive });
    expect(on.onnodeclick).not.toHaveBeenCalled();
    expect(on.onbackgroundclick).not.toHaveBeenCalled();
  },
);

test("a double click on a line is two clicks on it, and zooms as before", async () => {
  const { on, events, press } = await pressed();
  press();
  events.onClick(mouse());
  press();
  const keep = vi.fn();
  events.onDouble(mouse(), keep);
  expect(on.onedgeclick.mock.calls).toHaveLength(2);
  expect(keep).not.toHaveBeenCalled();
});

test("a press on a line that ends elsewhere is no click, and one that ends where it began is", async () => {
  const { on, events, press } = await pressed();
  press();
  events.onClick(mouse({ clientX: 60 }));
  expect(on.onedgeclick).not.toHaveBeenCalled();
  press();
  events.onClick(mouse());
  expect(on.onedgeclick).toHaveBeenCalledTimes(1);
});

test("an edge that has gone since the press tells nothing, and one that is still there is told", async () => {
  const { on, events, press } = await pressed();
  press(mouse(), { edge: EDGE, now: () => undefined });
  events.onClick(mouse());
  expect(on.onedgeclick).not.toHaveBeenCalled();
  expect(on.onbackgroundclick).not.toHaveBeenCalled();
  press();
  events.onClick(mouse());
  expect(on.onedgeclick).toHaveBeenCalledTimes(1);
});
