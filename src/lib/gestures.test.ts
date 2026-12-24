// Whose a wheel and a finger are. With a real wheel, a page that scrolls and fingers: site/browser/gestures.spec.ts and
// gestures-touch.spec.ts
import { expect, test, vi } from "vitest";
import { Gestures } from "./gestures.ts";

function setup(gestures: "drawing" | "shared", draggable = true) {
  const settings = vi.fn();
  const it = new Gestures(settings);
  it.choose(gestures, draggable);
  return { it, settings };
}

const eventOf = (original: Event) => ({
  original: original as WheelEvent,
  preventSigmaDefault: vi.fn(),
});
const fingers = (count: number) =>
  Object.assign(new Event("touchmove"), {
    touches: Array.from({ length: count }),
  });
const wheel = (held: WheelEventInit = {}) => new WheelEvent("wheel", held);

// Whether the view hears of it, and whether the library does with it what it would
function heard(
  gestures: "drawing" | "shared",
  original: Event,
  how: "take" | "hold",
) {
  const { it } = setup(gestures);
  const event = eventOf(original);
  const leave = vi.fn();
  it[how](event, leave);
  return {
    leaves: leave.mock.calls.length === 1,
    prevented: event.preventSigmaDefault.mock.calls.length === 1,
  };
}

const VIEWS = { leaves: true, prevented: false };

test.each([
  ["a wheel", wheel()],
  ["a wheel with Ctrl", wheel({ ctrlKey: true })],
  ["one finger", fingers(1)],
  ["two fingers", fingers(2)],
])("where the drawing keeps the gestures %s is for the view", (_, original) => {
  expect(heard("drawing", original, "take")).toEqual(VIEWS);
  expect(heard("drawing", original, "hold")).toEqual(VIEWS);
});

test.each([
  ["a wheel with Ctrl", wheel({ ctrlKey: true })],
  ["a wheel with Cmd", wheel({ metaKey: true })],
  ["two fingers", fingers(2)],
  ["the mouse", new MouseEvent("mousedown")],
])("where they are shared %s is for the view all the same", (_, original) => {
  expect(heard("shared", original, "take")).toEqual(VIEWS);
  expect(heard("shared", original, "hold")).toEqual(VIEWS);
});

test.each([
  ["a plain wheel", wheel()],
  ["a wheel with Shift", wheel({ shiftKey: true })],
  ["one finger", fingers(1)],
])(
  "where they are shared %s is the page's: the view does not hear of it, and the library does nothing with it",
  (_, original) => {
    expect(heard("shared", original, "take")).toEqual({
      leaves: false,
      prevented: true,
    });
    // A press may yet be a tap, which the library is to tell
    expect(heard("shared", original, "hold")).toEqual({
      leaves: false,
      prevented: false,
    });
  },
);

test("where they are shared a node is dragged by the mouse and not by a finger or a pen, and the library is told only of a change", () => {
  const { it, settings } = setup("shared");
  const mouse = { gestureTarget: "shared", enableNodeDrag: true };
  const finger = { gestureTarget: "shared", enableNodeDrag: false };
  it.pointer("mouse");
  expect(settings.mock.calls).toEqual([[mouse]]);
  it.pointer("touch");
  it.pointer("touch");
  it.pointer("pen");
  expect(settings.mock.calls).toEqual([[mouse], [finger]]);
  it.pointer("mouse");
  expect(settings).toHaveBeenLastCalledWith(mouse);
});

test("where the drawing keeps the gestures a finger drags a node, and nothing does that is not draggable", () => {
  const { it, settings } = setup("drawing");
  it.pointer("touch");
  const drags = { gestureTarget: "graph", enableNodeDrag: true };
  expect(settings.mock.calls).toEqual([[drags]]);
  it.choose("drawing", false);
  expect(settings).toHaveBeenLastCalledWith({
    ...drags,
    enableNodeDrag: false,
  });
  const { it: shared, settings: its } = setup("shared", false);
  shared.pointer("mouse");
  expect(its.mock.calls).toEqual([
    [{ gestureTarget: "shared", enableNodeDrag: false }],
  ]);
});

test("the view hears of a second tap that zooms, and of none that does not", () => {
  const { it } = setup("shared");
  const leave = vi.fn();
  it.double({ sigmaDefaultPrevented: true }, leave);
  expect(leave).not.toHaveBeenCalled();
  it.double({ sigmaDefaultPrevented: false }, leave);
  expect(leave).toHaveBeenCalledTimes(1);
});

test("gestures that are shared from now on hold from the next event on", () => {
  const { it } = setup("drawing");
  it.pointer("touch");
  const leave = vi.fn();
  it.take(eventOf(wheel()), leave);
  it.choose("shared", true);
  it.take(eventOf(wheel()), leave);
  expect(leave).toHaveBeenCalledTimes(1);
});
