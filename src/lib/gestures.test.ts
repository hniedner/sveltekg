// Whose a wheel and a finger are. With a real wheel, a page that scrolls and fingers: site/browser/gestures.spec.ts and
// gestures-touch.spec.ts
import { expect, test, vi } from "vitest";
import { Gestures } from "./gestures.ts";

function setup(
  gestures: "drawing" | "shared",
  draggable = true,
  isStill = () => false,
) {
  const settings = vi.fn();
  const it = new Gestures(settings, isStill);
  it.choose(gestures, draggable);
  return { it, settings };
}

// What sigma does by itself, and what it is told where nothing is to glide. Without the run-on's part of the last step the
// view would jump on by it
const MOVING = {
  inertiaRatio: 3,
  inertiaDuration: 200,
  doubleClickZoomingDuration: 200,
};
const STILL = {
  inertiaRatio: 0,
  inertiaDuration: 0,
  doubleClickZoomingDuration: 0,
};

const eventOf = (original: Event) => ({
  original: original as WheelEvent,
  preventSigmaDefault: vi.fn(),
});
const fingers = (count: number) =>
  Object.assign(new Event("touchmove"), {
    touches: Array.from({ length: count }),
  });
const wheel = (held: WheelEventInit = {}) => new WheelEvent("wheel", held);
const pointer = (pointerType: string, button = 0) => ({ pointerType, button });
const pen = Object.assign(new Event("pointerdown"), pointer("pen"));
const mouse = Object.assign(new Event("pointerdown"), pointer("mouse"));

// Whether the view hears of it, and whether the library does with it what it would
function heard(
  gestures: "drawing" | "shared",
  original: Event,
  how: "take" | "hold",
) {
  const { it } = setup(gestures);
  const event = eventOf(original);
  const leave = vi.fn();
  const waits = it[how](event, leave);
  if (how === "hold") expect(waits).toBe(leave.mock.calls.length === 0);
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
  ["a pen", pen],
])("where the drawing keeps the gestures %s is for the view", (_, original) => {
  expect(heard("drawing", original, "take")).toEqual(VIEWS);
  expect(heard("drawing", original, "hold")).toEqual(VIEWS);
});

test.each([
  ["a wheel with Ctrl", wheel({ ctrlKey: true })],
  ["a wheel with Cmd", wheel({ metaKey: true })],
  ["two fingers", fingers(2)],
  ["the mouse", mouse],
])("where they are shared %s is for the view all the same", (_, original) => {
  expect(heard("shared", original, "take")).toEqual(VIEWS);
  expect(heard("shared", original, "hold")).toEqual(VIEWS);
});

test.each([
  ["a plain wheel", wheel()],
  ["a wheel with Shift", wheel({ shiftKey: true })],
  ["one finger", fingers(1)],
  ["a pen", pen],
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
  const mouse = { ...MOVING, gestureTarget: "shared", enableNodeDrag: true };
  const finger = { ...MOVING, gestureTarget: "shared", enableNodeDrag: false };
  it.pointer(pointer("mouse"));
  expect(settings.mock.calls).toEqual([[mouse]]);
  it.pointer(pointer("touch"));
  it.pointer(pointer("touch"));
  it.pointer(pointer("pen"));
  expect(settings.mock.calls).toEqual([[mouse], [finger]]);
  it.pointer(pointer("mouse"));
  expect(settings).toHaveBeenLastCalledWith(mouse);
  // The library would keep the node for the next finger
  it.pointer(pointer("mouse", 2));
  expect(settings).toHaveBeenLastCalledWith(finger);
});

test("the library is told where the gestures come to be shared, or no longer are, though nodes are dragged as before", () => {
  const { it, settings } = setup("drawing");
  it.pointer(pointer("mouse"));
  settings.mockClear();
  it.choose("shared", true);
  it.choose("drawing", true);
  expect(settings.mock.calls).toEqual([
    [{ ...MOVING, gestureTarget: "shared", enableNodeDrag: true }],
    [{ ...MOVING, gestureTarget: "graph", enableNodeDrag: true }],
  ]);
});

test("fingers that move the view take it where the gestures are shared, as one may have come down beside the drawing; else the press has", () => {
  const heard: string[] = [];
  const view = {
    leave: () => void heard.push("leave"),
    pinch: () => void heard.push("pinch"),
  };
  const move = (gestures: "drawing" | "shared", count: number, is = false) => {
    const { it } = setup(gestures);
    const event = { ...eventOf(fingers(count)), sigmaDefaultPrevented: is };
    it.fingers(event as unknown as Parameters<Gestures["fingers"]>[0], view);
    return heard.splice(0);
  };
  expect(move("shared", 2)).toEqual(["leave", "pinch"]);
  expect(move("shared", 1)).toEqual([]);
  // Beside a finger by which the page scrolls
  expect(move("shared", 2, true)).toEqual(["pinch"]);
  expect(move("drawing", 2)).toEqual(["pinch"]);
});

test("where the drawing keeps the gestures a finger drags a node, and nothing does that is not draggable", () => {
  const { it, settings } = setup("drawing");
  it.pointer(pointer("touch"));
  it.pointer(pointer("mouse", 2));
  const drags = { ...MOVING, gestureTarget: "graph", enableNodeDrag: true };
  expect(settings.mock.calls).toEqual([[drags]]);
  it.choose("drawing", false);
  expect(settings).toHaveBeenLastCalledWith({
    ...drags,
    enableNodeDrag: false,
  });
  const { it: shared, settings: its } = setup("shared", false);
  shared.pointer(pointer("mouse"));
  expect(its.mock.calls).toEqual([
    [{ ...MOVING, gestureTarget: "shared", enableNodeDrag: false }],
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
  it.pointer(pointer("touch"));
  const leave = vi.fn();
  it.take(eventOf(wheel()), leave);
  it.choose("shared", true);
  it.take(eventOf(wheel()), leave);
  expect(leave).toHaveBeenCalledTimes(1);
});

test("the values for a view that glides are the library's own", async () => {
  const { DEFAULT_SETTINGS } = await import("sigma/settings");
  expect(DEFAULT_SETTINGS).toMatchObject(MOVING);
});

test.each(["drawing", "shared"] as const)(
  "%s: where nothing is to glide the library is told so from the start, and from the next press on where that changes",
  (gestures) => {
    let isStill = true;
    const { it, settings } = setup(gestures, true, () => isStill);
    expect(settings.mock.calls).toMatchObject([[STILL]]);
    it.pointer(pointer("mouse"));
    expect(settings).toHaveBeenCalledTimes(1);
    isStill = false;
    it.pointer(pointer("mouse"));
    it.pointer(pointer("mouse"));
    expect(settings.mock.calls.slice(1)).toMatchObject([[MOVING]]);
    isStill = true;
    it.pointer(pointer("mouse"));
    expect(settings.mock.calls.slice(2)).toMatchObject([[STILL]]);
  },
);
