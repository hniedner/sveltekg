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

interface Handlers {
  click(node: GraphNode, click: NodeClick): void;
  /** Answers whether anyone listens */
  dblclick(node: GraphNode): boolean;
  background(): void;
}

// In pixels: a hand does not hold a pointer quite still
const STILL = 5;

/**
 * Makes the application's clicks of what the drawing library tells. The library calls any second release within its
 * time a double click, also after a drag and on another node, and zooms.
 */
export class Pointer {
  readonly #handlers: Handlers;
  #pressed: Place = { x: 0, y: 0 };
  #last: Target | undefined;

  constructor(handlers: Handlers) {
    this.#handlers = handlers;
  }

  press({ x, y }: Place): void {
    this.#pressed = { x, y };
  }

  click(target: Target, event: Click): void {
    this.#last = target;
    if (target === "background") this.#handlers.background();
    else if (target !== "edge")
      this.#handlers.click(target, {
        additive: event.ctrlKey || event.metaKey || event.shiftKey,
      });
  }

  /** `keep` stops the zoom */
  double(
    target: Target,
    { x, y }: Place,
    event: Click,
    keep: () => void,
  ): void {
    const way = Math.hypot(x - this.#pressed.x, y - this.#pressed.y);
    if (way > STILL) return keep();
    const again = target === this.#last;
    this.click(target, event);
    if (!again || this.#listens(target)) keep();
  }

  #listens(target: Target): boolean {
    return typeof target !== "string" && this.#handlers.dblclick(target);
  }
}
