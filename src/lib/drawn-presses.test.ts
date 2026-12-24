// What a press on the drawing comes to: a click, a double click, a drag or a menu, and one of them only. With a real
// pointer: site/browser/interaction.spec.ts and context-menu.spec.ts
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { drawnGraph, edges, nodes } from "../../test/drawn-graph.ts";
import type { Under } from "./drawing-types.ts";
import type { GraphNode, GraphViewProps } from "./index.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const AT = { x: 30, y: 40 };
const [heart, organ] = nodes;
const HEART: Under = { node: heart };
const LONG = 1000;

const mouse = (init: MouseEventInit = {}) =>
  new MouseEvent("mousedown", {
    clientX: 7,
    clientY: 8,
    cancelable: true,
    ...init,
  });
// As much of a touch as is read of it: jsdom makes none
const finger = () =>
  ({
    touches: [{ clientX: 7, clientY: 8 }],
    changedTouches: [{ clientX: 7, clientY: 8 }],
  }) as unknown as TouchEvent;

/** A graph whose application listens to everything but what it is told not to, with what a user does to its drawing */
async function pressed(props: Partial<GraphViewProps<GraphNode>> = {}) {
  const on = {
    onnodeclick: vi.fn(),
    onnodedblclick: vi.fn(),
    onbackgroundclick: vi.fn(),
    onnodecontextmenu: vi.fn(),
    onedgecontextmenu: vi.fn(),
    onbackgroundcontextmenu: vi.fn(),
    oncurrent: vi.fn(),
  };
  const drawn = await drawnGraph({ ...on, ...props });
  const events = drawn.events();
  drawn.since();
  /** Whether the drawing library is kept from what it does itself */
  const kept = (act: (keep: () => void) => void): boolean => {
    const keep = vi.fn();
    act(keep);
    return keep.mock.calls.length > 0;
  };
  const press = (
    event: MouseEvent | TouchEvent = mouse(),
    under = HEART,
    waits = false,
  ) => events.onPress(AT, under, event, waits);
  return {
    ...drawn,
    on,
    events,
    kept,
    press,
    /** Pressed and let go, a little beside where it was pressed */
    click: (target: GraphNode | "background", event = mouse()) => {
      press(event, typeof target === "string" ? {} : { node: target });
      events.onClick(target, { x: AT.x + 1, y: AT.y }, event);
    },
    double: (target: GraphNode, event = mouse()) =>
      kept((keep) => {
        press(event, { node: target });
        events.onDouble(target, AT, event, keep);
      }),
    /** Drags the node by 5 along x, and answers what the drawing was asked for */
    drag: (cancel = () => {}) =>
      drawn.after(() => {
        events.onDragStart(heart, { x: 0, y: 0 }, cancel);
        events.onDrag(heart, { x: 5, y: 0 });
      }),
  };
}

test("a click hands over the application's own node and whether it adds, and one beside the nodes is of the background", async () => {
  const { on, click } = await pressed();
  click(heart);
  click(organ, mouse({ shiftKey: true }));
  click("background");
  expect(on.onnodeclick.mock.calls).toEqual([
    [heart, { additive: false }],
    [organ, { additive: true }],
  ]);
  expect(on.onnodeclick.mock.calls[0][0]).toBe(heart);
  expect(on.onbackgroundclick).toHaveBeenCalledTimes(1);
});

test("a press that is let go elsewhere is no click", async () => {
  const { on, press, events } = await pressed();
  press();
  events.onClick(heart, { x: AT.x + 50, y: AT.y }, mouse());
  expect(on.onnodeclick).not.toHaveBeenCalled();
});

test("a press on a node makes it the current one, and one beside the nodes leaves that", async () => {
  const { on, press } = await pressed();
  press(mouse(), { node: organ });
  press(mouse(), {});
  expect(on.oncurrent.mock.calls).toEqual([[organ]]);
  expect(on.oncurrent.mock.calls[0][0]).toBe(organ);
});

test("a double click is told of and does not zoom; where nobody listens the drawing library zooms", async () => {
  const { on, click, double, change } = await pressed();
  click(heart);
  expect(double(heart)).toBe(true);
  expect(on.onnodedblclick.mock.calls).toEqual([[heart, { additive: false }]]);
  expect(on.onnodedblclick.mock.calls[0][0]).toBe(heart);
  await change({ onnodedblclick: undefined });
  click(heart);
  expect(double(heart)).toBe(false);
});

test("a graph whose application listens to nothing takes clicks, presses and new layouts", async () => {
  const { click, double } = await pressed({
    onnodeclick: undefined,
    onnodedblclick: undefined,
    onbackgroundclick: undefined,
    oncurrent: undefined,
  });
  expect(() => {
    click(heart);
    double(heart);
    click("background");
  }).not.toThrow();
});

test("a node that is dragged goes with the pointer", async () => {
  const { press, drag, spot, events, kept } = await pressed();
  const { x, y } = spot("a")!;
  const cancel = vi.fn();
  press();
  expect(kept((keep) => events.onPointer(keep))).toBe(false);
  expect(drag(cancel)).toEqual([`put a ${x + 5} ${y}`]);
  expect(cancel).not.toHaveBeenCalled();
});

test.each<[string, Under, "onnodecontextmenu" | "onedgecontextmenu", object]>([
  ["a node", HEART, "onnodecontextmenu", heart],
  ["an edge", { edge: edges[0] }, "onedgecontextmenu", edges[0]],
])(
  "the browser's menu on %s gives way to the application's, which hears where",
  async (_, under, name, own) => {
    const { on, events } = await pressed();
    const event = mouse({ button: 2 });
    events.onMenu(under, event);
    expect(on[name].mock.calls).toEqual([[own, { x: 7, y: 8 }]]);
    expect(event.defaultPrevented).toBe(true);
  },
);

test("the browser's menu beside the nodes gives way to the application's, or stays where that listens to none", async () => {
  const { on, events, change } = await pressed();
  events.onMenu({}, mouse({ button: 2 }));
  expect(on.onbackgroundcontextmenu.mock.calls).toEqual([[{ x: 7, y: 8 }]]);
  await change({ onbackgroundcontextmenu: undefined });
  const event = mouse({ button: 2 });
  events.onMenu({}, event);
  expect(event.defaultPrevented).toBe(false);
});

test("a press with the secondary button clicks, drags, zooms and moves nothing, and the next press does", async () => {
  const { on, click, double, drag, events, kept } = await pressed();
  const secondary = mouse({ button: 2 });
  click(heart, secondary);
  expect(double(heart, secondary)).toBe(true);
  expect(kept((keep) => events.onPointer(keep))).toBe(true);
  const cancel = vi.fn();
  expect(drag(cancel)).toEqual([]);
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(on.onnodeclick).not.toHaveBeenCalled();
  expect(on.onnodedblclick).not.toHaveBeenCalled();
  click(heart);
  expect(on.onnodeclick).toHaveBeenCalledTimes(1);
  expect(drag()).toHaveLength(1);
});

test("a finger that stays on a node asks for its menu, and is no click", async () => {
  const { on, press, events, kept } = await pressed();
  press(finger());
  // It trembles
  expect(
    kept((keep) => events.onFingers([{ x: AT.x + 3, y: AT.y }], keep, vi.fn())),
  ).toBe(true);
  expect(on.onnodecontextmenu).not.toHaveBeenCalled();
  vi.advanceTimersByTime(LONG);
  expect(on.onnodecontextmenu.mock.calls).toEqual([[heart, { x: 7, y: 8 }]]);
  events.onClick(heart, AT, finger());
  expect(on.onnodeclick).not.toHaveBeenCalled();
});

test("a finger that moves drags the node, not before it has moved further than it trembles, and asks for no menu", async () => {
  const { on, press, drag, events, kept } = await pressed();
  press(finger());
  expect(drag()).toEqual([]);
  expect(
    kept((keep) =>
      events.onFingers([{ x: AT.x + 50, y: AT.y }], keep, vi.fn()),
    ),
  ).toBe(false);
  expect(drag()).toHaveLength(1);
  vi.advanceTimersByTime(LONG);
  expect(on.onnodecontextmenu).not.toHaveBeenCalled();
});

test.each([
  ["that is lifted", "onLift"],
  ["whose graph is taken off the page", "leave"],
] as const)("a finger %s asks for no menu", async (_, end) => {
  const { on, press, events, leave } = await pressed();
  press(finger());
  if (end === "leave") leave();
  else events[end]();
  vi.advanceTimersByTime(LONG);
  expect(on.onnodecontextmenu).not.toHaveBeenCalled();
});

test("a finger that may yet be the page's makes its node the current one, and takes the focus, once it has tapped or asked for a menu", async () => {
  const { on, press, events } = await pressed();
  const field = document.body.appendChild(document.createElement("input"));
  const current = (): unknown[] => on.oncurrent.mock.calls.splice(0).flat();
  field.focus();
  press(finger(), HEART, true);
  events.onCancel();
  events.onClick(heart, AT, finger());
  expect(current()).toEqual([]);
  expect(document.activeElement).toBe(field);
  press(finger(), HEART, true);
  events.onClick(heart, AT, finger());
  expect(current()).toEqual([heart]);
  expect(document.activeElement).not.toBe(field);
  press(finger(), { node: organ }, true);
  events.onDouble(organ, AT, finger(), vi.fn());
  expect(current()).toEqual([organ]);
  press(finger(), HEART, true);
  vi.advanceTimersByTime(LONG);
  expect(current()).toEqual([heart]);
  field.remove();
});

test("a finger that has asked for a menu scrolls nothing any more", async () => {
  const { press, events, kept } = await pressed();
  const move = () =>
    kept((stay) =>
      events.onFingers([{ x: AT.x, y: AT.y + 50 }], vi.fn(), stay),
    );
  press(finger());
  vi.advanceTimersByTime(LONG);
  expect(move()).toBe(true);
  press(finger());
  expect(move()).toBe(false);
});
