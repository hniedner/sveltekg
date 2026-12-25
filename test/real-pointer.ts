// A button or a finger on the fake drawing (fake-sigma.ts), as sigma 4.1.2 tells of it: the browser's event with where it
// is, a node that is dragged from the first move on, the view that goes along beside the nodes unless it is told not to,
// a click unless the pointer moved in three events, and a double click in place of the second click.
import { fireEvent } from "@testing-library/svelte";
import type { Place } from "../src/lib/layout/place.ts";
import type { FakeSigma } from "./fake-sigma.ts";

type Kind = "down" | "move" | "up";

const MOUSE = { down: "mousedown", move: "mousemove", up: "mouseup" };
const TOUCH = { down: "touchstart", move: "touchmove", up: "touchend" };

function originalOf(kind: Kind, { x, y }: Place, isFinger: boolean) {
  const point = { clientX: x, clientY: y };
  if (!isFinger) return new MouseEvent(MOUSE[kind], point);
  const touches = kind === "up" ? [] : [point];
  return { type: TOUCH[kind], touches, changedTouches: [point] };
}

/** An event of the library's, which remembers that it was told to do nothing of its own */
export function told(kind: Kind, at: Place, isFinger = false) {
  const event = {
    ...at,
    original: originalOf(kind, at, isFinger),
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
function browserTells(on: Element, kind: Kind, at: Place, isFinger: boolean) {
  const type = { down: "pointerDown", move: "pointerMove", up: "pointerUp" };
  void fireEvent[type[kind] as "pointerDown"](on, {
    ...{ button: 0, isPrimary: true, pointerId: 1 },
    ...{ pointerType: isFinger ? "touch" : "mouse" },
    ...{ clientX: at.x, clientY: at.y },
  });
}

export interface Held {
  /** So many pixels from where it came down */
  move(dx: number, dy: number): void;
  up(): void;
}

/** Comes down at a spot, on the node with this key or beside the graph. `second`: right after a click on the same */
export function press(
  sigma: FakeSigma,
  from: Place,
  node?: string,
  { isFinger = false, second = false } = {},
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
  const down = told("down", at, isFinger);
  browserTells(sigma.mouse.container, "down", at, isFinger);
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
  return {
    move(dx, dy) {
      const to = { x: from.x + dx, y: from.y + dy };
      const event = told("move", to, isFinger);
      browserTells(sigma.mouse.container, "move", to, isFinger);
      captor.emit(isFinger ? "touchmove" : "mousemovebody", {
        ...event,
        ...fingers([to], [at]),
      });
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
      browserTells(sigma.mouse.container, "up", at, isFinger);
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
