import { DEV } from "esm-env";
import { untrack } from "svelte";
import { dragging } from "./drag.js";
import type { Drawing } from "./drawing-types.ts";
import type { Positions } from "./layout/positions.ts";
import type { Pointer } from "./pointer.ts";
import type { GraphLayout, GraphNode, LayoutFunction } from "./types.ts";

/** The drawing and where its nodes stand, once the library is loaded */
export interface Stage {
  readonly drawing: Drawing;
  readonly positions: Positions;
}

interface Hears {
  ready(stage: Stage): void;
  failed(): void;
  /** Without a node it is beside them */
  press(node: GraphNode | undefined): void;
  /** The browser has taken the drawing away, or given it back */
  lost(now: boolean): void;
  /** A layout of the application's own has answered */
  answered(): void;
}

// The layouts apart from the library that draws: together they are nearly as large as Vite lets one part be without a
// warning
const load = () =>
  Promise.all([import("./drawing.js"), import("./layout/positions.js")]);

/** Loads the drawing library and draws into the element; returns what ends both */
export function start(
  element: HTMLElement,
  pointer: Pointer,
  hears: Hears,
): () => void {
  let ended = false;
  let own: Drawing | undefined;
  load()
    .then(([{ createDrawing }, { Positions }]) => {
      if (ended) return;
      const positions = new Positions(() => hears.answered());
      own = createDrawing(element, {
        onPress: (at, node) => {
          pointer.press(at);
          hears.press(node);
        },
        onClick: (...what) => pointer.click(...what),
        onDouble: (...what) => pointer.double(...what),
        ...dragging(positions, (id, place) => own?.put(id, place)),
        onLost: () => hears.lost(true),
        onRestored: () => hears.lost(false),
      });
      hears.ready({ drawing: own, positions });
    })
    .catch((error: unknown) => {
      if (ended) return;
      hears.failed();
      if (DEV) console.error("SvelteKG: the graph could not be drawn.", error);
    });
  return () => {
    ended = true;
    own?.destroy();
  };
}

/** What a layout of the application's own reads of its state does not have the graph laid out again */
export const untracked = (layout: GraphLayout | LayoutFunction) =>
  typeof layout === "function"
    ? (...asks: Parameters<LayoutFunction>) => untrack(() => layout(...asks))
    : layout;
