import { DEV } from "esm-env";
import { untrack } from "svelte";
import type { GraphData } from "./data.ts";
import { dragging } from "./drag.js";
import type { Drawing, DrawingEvents, Under } from "./drawing-types.ts";
import type { Positions } from "./layout/positions.ts";
import type { Ruler } from "./label-pen.ts";
import type { Seen } from "./layout/seen.ts";
import { lettersOf } from "./legible.js";
import { MenuPress, type Tell } from "./menu-press.js";
import type { Pointer } from "./pointer.ts";
import { sizing } from "./sizing.js";
import type {
  GraphLayout,
  GraphNode,
  LayoutFunction,
  LayoutOptions,
} from "./types.ts";

/** The drawing and where its nodes stand, once the library is loaded */
export interface Stage {
  readonly drawing: Drawing;
  readonly positions: Positions;
  /** To be called when something was drawn. Answers whether it can be looked at, or something else will take its place */
  readonly drew: () => boolean;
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
  /** A layout of the application's own has answered for a graph that is seen */
  answered(): void;
  /**
   * There is something to look at by now: the size of the view is at rest, or such a layout has answered. `isOther`: than
   * what was drawn until then
   */
  seen(isOther: boolean): void;
}

// The names as the drawing writes them, and the size of the view
const seenIn =
  (ruler: () => Ruler, size: ReturnType<typeof sizing>) =>
  ({ nodes }: GraphData, isGrown: boolean): Seen => {
    const pen = ruler();
    const view = isGrown ? size.grown() : size.anew();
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
  onPress(at, under, event, waits) {
    pointer.press(at);
    press.down(event, at, hears.menu(under));
    press.tell(() => hears.press(under.node), waits);
  },
  onAgain: () => pointer.again(),
  onFingers(at, keep, stay) {
    if (press.move(at)) keep();
    if (press.isMenu) stay();
  },
  onPointer(keep) {
    if (press.isOther) keep();
  },
  onLift: () => press.end(),
  onCancel: () => press.cancel(),
  onMenu: (under, event) => press.menu(event, hears.menu(under)),
  onClick(...what) {
    if (press.isOther) return;
    press.taken();
    pointer.click(...what);
  },
  onDouble(target, at, event, keep) {
    if (press.isOther) return keep();
    press.taken();
    pointer.double(target, at, event, keep);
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
      const positions = new Positions(() =>
        positions.awaited === "anew" ? hears.seen(true) : hears.answered(),
      );
      // Before the drawing, which so has the new places when it fits them into the size
      const size = sizing(element, ({ isLayout, isDrawing }) => {
        // The application's own layout knows of no size, and is not asked again for one
        if (isLayout && positions.active) positions.forget();
        hears.seen(isLayout || isDrawing);
      });
      leaveSize = size.end;
      positions.seen = seenIn(() => own!.ruler(), size);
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
      const drew = () => size.drew() && positions.awaited !== "anew";
      hears.ready({ drawing: own, positions, drew });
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

/** The options with what is null in them, as from a stored setting, left to its default */
export function optionsOf(
  given: LayoutOptions | null | undefined,
): LayoutOptions {
  const { hierarchyTypes, direction, center } = given ?? {};
  return {
    hierarchyTypes: hierarchyTypes ?? undefined,
    direction: direction ?? undefined,
    center: center ?? undefined,
  };
}
