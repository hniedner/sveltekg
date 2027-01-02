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
const finger = (clientX = 7) =>
  ({
    touches: [{ clientX, clientY: 8 }],
    changedTouches: [{ clientX, clientY: 8 }],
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
  ) => events.onPress(under, event, waits);
  return {
    ...drawn,
    on,
    events,
    kept,
    press,
    /** Pressed and let go */
    click: (target: GraphNode | "background", event = mouse()) => {
      press(event, typeof target === "string" ? {} : { node: target });
      events.onClick(event);
    },
    double: (target: GraphNode, event = mouse()) =>
      kept((keep) => {
        press(event, { node: target });
        events.onDouble(event, keep);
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

test.each([
  ["elsewhere", 40, 0],
  ["as far as a finger rolls", 9, 1],
])(
  "a press that is let go %s, by %i pixels, makes %i clicks",
  async (_, by, clicks) => {
    const { on, press, events, kept } = await pressed();
    const there = mouse({ clientX: 7 + by });
    press();
    events.onClick(there);
    expect(on.onnodeclick).toHaveBeenCalledTimes(clicks);
    // Nor is it the second of two, by which the library zooms
    press();
    expect(kept((keep) => events.onDouble(there, keep))).toBe(true);
    expect(on.onnodedblclick).toHaveBeenCalledTimes(clicks);
  },
);

test("a finger that has moved, has asked for a menu or was taken for the page is no tap to the drawing library, which would count it for a double one", async () => {
  const { press, events, kept } = await pressed();
  const isTap = (at?: number) =>
    !kept((keep) => events.onLift(finger(at), keep));
  press(finger());
  expect(isTap()).toBe(true);
  press(finger());
  expect(isTap(47)).toBe(false);
  press(finger());
  vi.advanceTimersByTime(LONG);
  expect(isTap()).toBe(false);
  press(finger());
  events.onCancel();
  expect(isTap()).toBe(false);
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
    const { on, press, events } = await pressed();
    const event = mouse({ button: 2 });
    press(event, under);
    // What is there by now, as the page may have moved the drawing
    events.onMenu({}, event);
    expect(on[name].mock.calls).toEqual([[own, { x: 7, y: 8 }]]);
    expect(event.defaultPrevented).toBe(true);
  },
);

test("where the browser asks for its menu when the button is let go elsewhere, it is that of what is there", async () => {
  const { on, press, events } = await pressed();
  press(mouse({ button: 2 }));
  events.onMenu({ edge: edges[0] }, mouse({ button: 2, clientX: 57 }));
  expect(on.onnodecontextmenu).not.toHaveBeenCalled();
  expect(on.onedgecontextmenu.mock.calls).toEqual([
    [edges[0], { x: 57, y: 8 }],
  ]);
});

test("a press that may yet be the page's is told of later, and of no node where that has gone meanwhile", async () => {
  const { on, press, events } = await pressed();
  let now: Under | undefined = HEART;
  const under = { ...HEART, now: () => now };
  press(finger(), under, true);
  expect(on.oncurrent).not.toHaveBeenCalled();
  events.onClick(finger());
  expect(on.oncurrent.mock.calls).toEqual([[heart]]);
  press(finger(), under, true);
  now = undefined;
  events.onClick(finger());
  expect(on.oncurrent).toHaveBeenCalledTimes(1);
  expect(on.onnodeclick).toHaveBeenCalledTimes(1);
});

test("a press that the browser tells of twice, as a pen's and a finger's, is one: no double click", async () => {
  const { on, press, events } = await pressed();
  press();
  events.onAgain();
  press(finger(), {});
  events.onClick(finger());
  expect(on.onnodeclick).toHaveBeenCalledTimes(1);
  expect(on.onbackgroundclick).not.toHaveBeenCalled();
});

test("a finger that rests on an edge that goes meanwhile asks for no menu", async () => {
  const { on, press } = await pressed();
  let now: Under | undefined = { edge: { ...edges[0] } };
  const under = { edge: edges[0], now: () => now };
  press(finger(), under);
  vi.advanceTimersByTime(LONG);
  expect(on.onedgecontextmenu.mock.calls.splice(0)).toEqual([
    [now.edge, { x: 7, y: 8 }],
  ]);
  press(finger(), under);
  now = undefined;
  vi.advanceTimersByTime(LONG);
  expect(on.onedgecontextmenu).not.toHaveBeenCalled();
});

test("a menu is for the node as it is by then, and for none that has gone since the press", async () => {
  const { on, press, events } = await pressed();
  const renamed = { ...heart, label: "The heart" };
  let now: GraphNode | undefined = renamed;
  const under = { node: heart, now: () => now && { node: now } };
  press(finger(), under);
  vi.advanceTimersByTime(LONG);
  expect(on.onnodecontextmenu.mock.calls.splice(0)).toEqual([
    [renamed, { x: 7, y: 8 }],
  ]);
  press(finger(), under);
  now = undefined;
  vi.advanceTimersByTime(LONG);
  events.onMenu({}, finger());
  expect(on.onnodecontextmenu).not.toHaveBeenCalled();
  expect(on.onbackgroundcontextmenu).not.toHaveBeenCalled();
});

test("the browser's menu beside the nodes gives way to the application's, or stays where that listens to none", async () => {
  const { on, press, events, change } = await pressed();
  press(mouse({ button: 2 }), {});
  events.onMenu(HEART, mouse({ button: 2 }));
  expect(on.onbackgroundcontextmenu.mock.calls).toEqual([[{ x: 7, y: 8 }]]);
  await change({ onbackgroundcontextmenu: undefined });
  const event = mouse({ button: 2 });
  press(event, {});
  events.onMenu(HEART, event);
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
  expect(kept((keep) => events.onFingers(finger(10), keep, vi.fn()))).toBe(
    true,
  );
  expect(on.onnodecontextmenu).not.toHaveBeenCalled();
  vi.advanceTimersByTime(LONG);
  expect(on.onnodecontextmenu.mock.calls).toEqual([[heart, { x: 7, y: 8 }]]);
  events.onClick(finger());
  expect(on.onnodeclick).not.toHaveBeenCalled();
});

test("a finger that moves drags the node, not before it has moved further than it trembles, and asks for no menu", async () => {
  const { on, press, drag, events, kept } = await pressed();
  press(finger());
  expect(drag()).toEqual([]);
  expect(kept((keep) => events.onFingers(finger(57), keep, vi.fn()))).toBe(
    false,
  );
  expect(drag()).toHaveLength(1);
  vi.advanceTimersByTime(LONG);
  expect(on.onnodecontextmenu).not.toHaveBeenCalled();
});

test("two fingers, the first of them on a node, drag no node: they move and zoom the view", async () => {
  const { press, drag, events } = await pressed();
  press(finger());
  const { touches } = finger();
  const both = { touches: [touches[0], touches[0]] };
  events.onFingers(both as unknown as TouchEvent, vi.fn(), vi.fn());
  const cancel = vi.fn();
  expect(drag(cancel)).toEqual([]);
  expect(cancel).toHaveBeenCalledOnce();
  // One of them alone, or a mouse, drags again
  press();
  expect(drag()).toHaveLength(1);
});

type Drawn = Awaited<ReturnType<typeof pressed>>;
test.each<[string, (drawn: Drawn) => void]>([
  ["that is lifted", ({ events }) => events.onLift(finger(), vi.fn())],
  ["whose graph is taken off the page", ({ leave }) => leave()],
  [
    "that has a second one beside it",
    ({ events }) => {
      const { touches } = finger();
      const both = { touches: [touches[0], touches[0]] };
      events.onFingers(both as unknown as TouchEvent, vi.fn(), vi.fn());
    },
  ],
])("a finger %s asks for no menu", async (_, end) => {
  const drawn = await pressed();
  const { on, press } = drawn;
  press(finger());
  end(drawn);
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
  events.onClick(finger());
  // A pen that flicks over the node: the library calls so few movements a click, and a second one a double click
  press(mouse(), HEART, true);
  events.onClick(mouse({ clientX: 57 }));
  press(mouse(), HEART, true);
  events.onDouble(mouse({ clientX: 57 }), vi.fn());
  expect(current()).toEqual([]);
  expect(document.activeElement).toBe(field);
  press(finger(), HEART, true);
  events.onClick(finger());
  expect(current()).toEqual([heart]);
  expect(document.activeElement).not.toBe(field);
  press(finger(), { node: organ }, true);
  events.onDouble(finger(), vi.fn());
  expect(current()).toEqual([organ]);
  press(finger(), HEART, true);
  vi.advanceTimersByTime(LONG);
  expect(current()).toEqual([heart]);
  field.remove();
});

test("a finger that has asked for a menu scrolls nothing any more", async () => {
  const { press, events, kept } = await pressed();
  const move = () =>
    kept((stay) => events.onFingers(finger(57), vi.fn(), stay));
  press(finger());
  vi.advanceTimersByTime(LONG);
  expect(move()).toBe(true);
  press(finger());
  expect(move()).toBe(false);
});

test("a finger that came down beside a dot drags the view and not the dot, and its long press is of what has a menu", async () => {
  const beside: Under = { ...HEART, isBeside: true };
  const { press, drag, on } = await pressed();
  const cancel = vi.fn();
  press(finger(), beside);
  expect(drag(cancel)).toEqual([]);
  expect(cancel).toHaveBeenCalledTimes(1);
  press(finger(), beside);
  vi.advanceTimersByTime(LONG);
  expect(on.onnodecontextmenu).toHaveBeenCalledTimes(1);
  const other = await pressed({ onnodecontextmenu: undefined });
  other.press(finger(), beside);
  vi.advanceTimersByTime(LONG);
  expect(other.on.onbackgroundcontextmenu).toHaveBeenCalledTimes(1);
});

test("a tablet's pen that comes down beside a dot drags the view too: its first event was on nothing, and the finger's that follows is beside the dot", async () => {
  const { press, drag, events } = await pressed();
  const cancel = vi.fn();
  press(mouse(), {});
  events.onAgain();
  press(finger(), { ...HEART, isBeside: true });
  expect(drag(cancel)).toEqual([]);
  expect(cancel).toHaveBeenCalledTimes(1);
});

test("a dot beside which a finger came down is the current one once it is tapped, and not where the finger moves the view", async () => {
  const { press, events, on } = await pressed();
  press(finger(), { ...HEART, isBeside: true });
  events.onFingers(
    finger(60),
    () => {},
    () => {},
  );
  expect(on.oncurrent).not.toHaveBeenCalled();
  press(finger(), { ...HEART, isBeside: true });
  events.onClick(finger());
  expect(on.oncurrent).toHaveBeenCalledWith(heart);
});
