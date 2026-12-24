import type { Place } from "./layout/place.ts";
import type { GraphNode } from "./types.ts";

/** How a node was clicked */
export interface NodeClick {
  /** With Ctrl, Cmd or Shift held, which adds to a selection */
  readonly additive: boolean;
}

/** What is under the pointer */
export type Target = GraphNode | "edge" | "background";

type Click = MouseEvent | TouchEvent;

/** What the application hears */
export interface Handlers {
  readonly click: (node: GraphNode, click: NodeClick) => void;
  /** Answers whether anyone listens */
  readonly dblclick: (node: GraphNode, click: NodeClick) => boolean;
  readonly background: () => void;
}

interface Listens {
  readonly onnodeclick: Handlers["click"] | undefined;
  readonly onnodedblclick:
    ((node: GraphNode, click: NodeClick) => void) | undefined;
  readonly onbackgroundclick: (() => void) | undefined;
}

/** What the application listens to by the time of a click */
export const handlersOf = (now: () => Listens): Handlers => ({
  click: (node, click) => now().onnodeclick?.(node, click),
  dblclick(node, click) {
    const { onnodedblclick } = now();
    onnodedblclick?.(node, click);
    return onnodedblclick !== undefined;
  },
  background: () => now().onbackgroundclick?.(),
});

// In pixels, as far as the library lets a finger roll in a tap: a hand does not hold a pointer quite still
const STILL = 10;

export const isAdditive = ({ ctrlKey, metaKey, shiftKey }: Click) =>
  ctrlKey || metaKey || shiftKey;

// No id is taken for an edge or the background
const nameOf = (target: Target): string =>
  typeof target === "string" ? target : `node ${target.id}`;

/**
 * Makes the application's clicks of what the drawing library tells. The library calls any second release within its
 * time a double click, also after a drag and on another node, and zooms. A drag of a few movements it calls a click.
 */
export class Pointer {
  readonly #handlers: Handlers;
  #pressed: Place = { x: 0, y: 0 };
  // What the last press has clicked, and the one before it: by id, for the data may change in between
  #clicked: string | undefined;
  #before: string | undefined;

  constructor(handlers: Handlers) {
    this.#handlers = handlers;
  }

  press({ x, y }: Place): void {
    this.#pressed = { x, y };
    this.#before = this.#clicked;
    this.#clicked = undefined;
  }

  /** The press that was told last is told once more: it is one */
  again(): void {
    this.#clicked = this.#before;
  }

  click(target: Target, at: Place, event: Click): void {
    if (this.#dragged(at)) return;
    this.#clicked = nameOf(target);
    if (target === "background") this.#handlers.background();
    else if (target !== "edge")
      this.#handlers.click(target, { additive: isAdditive(event) });
  }

  /** `keep` stops the zoom */
  double(target: Target, at: Place, event: Click, keep: () => void): void {
    this.click(target, at, event);
    const again = this.#clicked !== undefined && this.#clicked === this.#before;
    if (!again || this.#listens(target, event)) keep();
  }

  #dragged({ x, y }: Place): boolean {
    return Math.hypot(x - this.#pressed.x, y - this.#pressed.y) > STILL;
  }

  #listens(target: Target, event: Click): boolean {
    return (
      typeof target !== "string" &&
      this.#handlers.dblclick(target, { additive: isAdditive(event) })
    );
  }
}
