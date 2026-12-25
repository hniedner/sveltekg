// A button or a finger on the fake drawing (fake-sigma.ts), as sigma 4.1.2 tells of it: the browser's event with where it
// is, a node that is dragged from the first move on, the view that goes along beside the nodes unless it is told not to,
// a click unless the pointer moved in three events, and a double click in place of the second click. Of another button
// than the first it tells no more than that it came down, and of two fingers not that the last one was lifted.
import { fireEvent } from "@testing-library/svelte";
import type { Place } from "../src/lib/layout/place.ts";
import type { FakeSigma } from "./fake-sigma.ts";

type Kind = "down" | "move" | "up";

const MOUSE = { down: "mousedown", move: "mousemove", up: "mouseup" };
const TOUCH = { down: "touchstart", move: "touchmove", up: "touchend" };

function originalOf(
  kind: Kind,
  { x, y }: Place,
  isFinger: boolean,
  { button = 0, buttons = 1 } = {},
) {
  const point = { clientX: x, clientY: y };
  if (!isFinger)
    return new MouseEvent(MOUSE[kind], { ...point, button, buttons });
  const touches = kind === "up" ? [] : [point];
  return { type: TOUCH[kind], touches, changedTouches: [point] };
}

/** An event of the library's, which remembers that it was told to do nothing of its own */
export function told(
  kind: Kind,
  at: Place,
  isFinger = false,
  on: { button?: number; buttons?: number } = {},
) {
  const event = {
    ...at,
    original: originalOf(kind, at, isFinger, on),
    sigmaDefaultPrevented: false,
    preventSigmaDefault: () => void (event.sigmaDefaultPrevented = true),
  };
  return event;
}

const payload = (event: ReturnType<typeof told>, node?: string) => ({
  node,
  event,
  preventSigmaDefault: event.preventSigmaDefault,
});

// What the browser itself tells, to whoever listens to it and not to the library
function browserTells(
  on: Element,
  kind: Kind,
  at: Place,
  isFinger: boolean,
  { button = 0, buttons = 1, left = 0 } = {},
) {
  const type = { down: "pointerDown", move: "pointerMove", up: "pointerUp" };
  void fireEvent[type[kind] as "pointerDown"](on, {
    ...{ button, buttons, isPrimary: true, pointerId: 1 },
    ...{ pointerType: isFinger ? "touch" : "mouse" },
    ...{ clientX: at.x, clientY: at.y },
  });
  if (!isFinger) return;
  const point = { clientX: at.x, clientY: at.y };
  const touches = Array(kind === "up" ? left : 1 + left).fill(point);
  const event = new Event(TOUCH[kind], { bubbles: true });
  on.dispatchEvent(Object.assign(event, { touches, changedTouches: [point] }));
}

export interface Held {
  /** So many pixels from where it came down */
  move(dx: number, dy: number): void;
  up(): void;
  /** The pointer is there with no button down, of which the browser has not told */
  hover(dx: number, dy: number): void;
}

/** Comes down at a spot, on the node with this key or beside the graph. `second`: right after a click on the same */
export function press(
  sigma: FakeSigma,
  from: Place,
  node?: string,
  { isFinger = false, second = false, button = 0 } = {},
): Held {
  const on = node === undefined ? "Stage" : "Node";
  const captor = isFinger ? sigma.touch : sigma.mouse;
  let at = from;
  let moves = 0;
  const tell = (name: string, event: ReturnType<typeof told>) =>
    sigma.events.emit(name, payload(event, node));
  // Of fingers the library also tells where each one is
  const fingers = (now: Place[], before: Place[]) =>
    isFinger ? { touches: now, previousTouches: before } : {};
  const down = told("down", at, isFinger, { button });
  browserTells(sigma.mouse.container, "down", at, isFinger, { button });
  let isUp = false;
  captor.emit(isFinger ? "touchdown" : "mousedown", {
    ...down,
    ...fingers([at], []),
  });
  tell(`down${on}`, down);
  // As sigma pans: the graph stays under the pointer
  const pan = (to: Place) => {
    const [was, is] = [at, to].map((spot) => sigma.viewportToFramedGraph(spot));
    const { x, y } = sigma.state;
    sigma.set({ x: x + was.x - is.x, y: y + was.y - is.y });
  };
  const layer = sigma.mouse.container;
  return {
    hover(dx, dy) {
      const to = { x: from.x + dx, y: from.y + dy };
      browserTells(layer, "move", to, isFinger, { buttons: 0 });
      captor.emit("mousemovebody", told("move", to, false, { buttons: 0 }));
    },
    move(dx, dy) {
      const to = { x: from.x + dx, y: from.y + dy };
      const buttons = isUp ? 0 : 1;
      const event = told("move", to, isFinger, { buttons });
      browserTells(layer, "move", to, isFinger, { buttons });
      captor.emit(isFinger ? "touchmove" : "mousemovebody", {
        ...event,
        ...fingers([to], [at]),
      });
      if (isUp || button !== 0) return;
      moves += 1;
      if (node !== undefined) {
        if (moves === 1) tell("nodeDragStart", event);
        tell("nodeDrag", event);
        event.preventSigmaDefault();
      }
      if (!event.sigmaDefaultPrevented) pan(to);
      at = to;
    },
    up() {
      const event = told("up", at, isFinger);
      // Of a second click the library keeps this from the window
      if (!second)
        browserTells(layer, "up", at, isFinger, { button, buttons: 0 });
      isUp = true;
      if (button !== 0) return;
      captor.emit(isFinger ? "touchup" : "mouseup", {
        ...event,
        ...fingers([], [at]),
      });
      tell(`up${on}`, event);
      if (moves > 0 && node !== undefined) tell("nodeDragEnd", event);
      if (moves < 3) tell(second ? `doubleClick${on}` : `click${on}`, event);
    },
  };
}

/** Two fingers move, and are lifted one after the other */
export function pinch(sigma: FakeSigma, from: Place): void {
  const [layer, { touch }] = [sigma.mouse.container, sigma];
  const other = { x: from.x + 80, y: from.y };
  const two = (kind: Kind, now: Place[], before: Place[]) => ({
    ...told(kind, from, true),
    original: {
      type: TOUCH[kind],
      touches: now.map(({ x, y }) => ({ clientX: x, clientY: y })),
      changedTouches: [{ clientX: from.x, clientY: from.y }],
    },
    ...{ touches: now, previousTouches: before },
  });
  browserTells(layer, "down", from, true);
  touch.emit("touchdown", two("down", [from], []));
  browserTells(layer, "down", other, true, { left: 1 });
  touch.emit("touchdown", two("down", [from, other], [from]));
  sigma.events.emit("downStage", { event: two("down", [from, other], [from]) });
  const wide = [from, { x: other.x + 40, y: other.y }];
  browserTells(layer, "move", wide[1], true, { left: 1 });
  touch.emit("touchmove", two("move", wide, [from, other]));
  browserTells(layer, "up", wide[1], true, { left: 1 });
  // As if it had come down anew
  touch.emit("touchdown", two("down", [from], wide));
  touch.emit("touchup", two("up", [from], wide));
  browserTells(layer, "up", from, true);
}
