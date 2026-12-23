import { DEV } from "esm-env";
import { untrack } from "svelte";
import type { GraphData } from "./data.ts";
import { dragging } from "./drag.js";
import type { Drawing, DrawingEvents, Under } from "./drawing-types.ts";
import type { Positions } from "./layout/positions.ts";
import { Pen } from "./label-pen.js";
import type { Seen } from "./layout/seen.ts";
import { lettersOf } from "./legible.js";
import { MenuPress, type Tell } from "./menu-press.js";
import type { Pointer } from "./pointer.ts";
import { sizing } from "./sizing.js";
import type { GraphLayout, GraphNode, LayoutFunction } from "./types.ts";

/** The drawing and where its nodes stand, once the library is loaded */
export interface Stage {
  readonly drawing: Drawing;
  readonly positions: Positions;
  /** No layout of it is seen yet: it waits for its first size, or for the application's own to answer */
  readonly isUnseen: () => boolean;
}

interface Hears {
  ready(stage: Stage): void;
  failed(): void;
  /** Without a node it is beside them */
  press(node: GraphNode | undefined): void;
  /** What tells the application that a menu is asked for there, if it listens to that */
  menu(under: Under): Tell;
  /** The browser has taken the drawing away, or given it back */
  lost(now: boolean): void;
  /** The graph is to be drawn as it is laid out by now: a layout of the application's own has answered, for one */
  answered(): void;
}

// The names in the element's font, and its size
const seenIn =
  (element: HTMLElement, sizeNow: () => Seen["view"]) =>
  ({ nodes }: GraphData): Seen => {
    const pen = new Pen(document.createElement("canvas"), element);
    pen.takeFont();
    const view = sizeNow();
    const letters = lettersOf(nodes.length, view, pen.font);
    return { width: pen.width, line: pen.height, view, letters };
  };

// The layouts apart from the library that draws: together they are nearly as large as Vite lets one part be without a
// warning
const load = () =>
  Promise.all([import("./drawing.js"), import("./layout/positions.js")]);

type Presses = Omit<DrawingEvents, "onLost" | "onRestored">;

// Clicks, drags and what asks for a menu: a press is one of them
const pressing = (
  pointer: Pointer,
  hears: Pick<Hears, "press" | "menu">,
  press: MenuPress,
  drags: Pick<Presses, "onDragStart" | "onDrag">,
): Presses => ({
  onPress(at, under, event) {
    pointer.press(at);
    press.down(event, at, hears.menu(under));
    hears.press(under.node);
  },
  onFingers(at, keep) {
    if (press.move(at)) keep();
  },
  onPointer(keep) {
    if (press.isOther) keep();
  },
  onLift: () => press.end(),
  onMenu: (under, event) => press.menu(event, hears.menu(under)),
  onClick(...what) {
    if (!press.isOther) pointer.click(...what);
  },
  onDouble(target, at, event, keep) {
    if (press.isOther) keep();
    else pointer.double(target, at, event, keep);
  },
  onDragStart(node, at, cancel) {
    drags.onDragStart(press.isOther ? undefined : node, at, cancel);
  },
  onDrag(...what) {
    if (!press.isStill) drags.onDrag(...what);
  },
});

/** Loads the drawing library and draws into the element; returns what ends both */
export function start(
  element: HTMLElement,
  pointer: Pointer,
  hears: Hears,
): () => void {
  let ended = false;
  let own: Drawing | undefined;
  let leaveSize: (() => void) | undefined;
  const press = new MenuPress();
  load()
    .then(([{ createDrawing }, { Positions }]) => {
      if (ended) return;
      const positions = new Positions(() => hears.answered());
      // Before the drawing, which so has the new places when it fits them into the size
      const size = sizing(element, () => {
        // Nobody has seen it yet, or for no longer than a size takes to come to rest
        positions.forget();
        hears.answered();
      });
      leaveSize = size.end;
      positions.seen = seenIn(element, size.now);
      own = createDrawing(element, {
        ...pressing(
          pointer,
          hears,
          press,
          dragging(positions, (id, place) => own?.put(id, place)),
        ),
        onLost: () => hears.lost(true),
        onRestored: () => hears.lost(false),
      });
      const isUnseen = () => positions.awaited === "anew" || size.isUnseen();
      hears.ready({ drawing: own, positions, isUnseen });
    })
    .catch((error: unknown) => {
      if (ended) return;
      hears.failed();
      if (DEV) console.error("SvelteKG: the graph could not be drawn.", error);
    });
  return () => {
    ended = true;
    press.end();
    leaveSize?.();
    own?.destroy();
  };
}

/** What a layout of the application's own reads of its state does not have the graph laid out again */
export const untracked = (layout: GraphLayout | LayoutFunction) =>
  typeof layout === "function"
    ? (...asks: Parameters<LayoutFunction>) => untrack(() => layout(...asks))
    : layout;
