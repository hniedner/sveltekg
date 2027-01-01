import type { Under } from "./drawing-types.ts";
import type { Place } from "./layout/place.ts";
import { isSameEdge } from "./pressed.js";
import type { GraphEdge, GraphNode } from "./types.ts";

/** How a node was clicked */
export interface NodeClick {
  /** With Ctrl, Cmd or Shift held, which adds to a selection */
  readonly additive: boolean;
}

type Click = MouseEvent | TouchEvent;

/** What the application hears */
export interface Handlers {
  readonly click: (node: GraphNode, click: NodeClick) => void;
  /** Answers whether anyone listens */
  readonly dblclick: (node: GraphNode, click: NodeClick) => boolean;
  readonly background: () => void;
  readonly edge?: ((edge: GraphEdge, click: NodeClick) => void) | undefined;
}

interface Listens {
  readonly onnodeclick: Handlers["click"] | undefined;
  readonly onnodedblclick:
    ((node: GraphNode, click: NodeClick) => void) | undefined;
  readonly onbackgroundclick: (() => void) | undefined;
  readonly onedgeclick: Handlers["edge"] | undefined;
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
  edge: (edge, click) => now().onedgeclick?.(edge, click),
});

// In pixels, as far as the library lets a finger roll in a tap: a hand does not hold a pointer quite still
export const STILL = 10;

export const isAdditive = ({ ctrlKey, metaKey, shiftKey }: Click) =>
  Boolean(ctrlKey || metaKey || shiftKey);

const idOf = ({ node }: Under) => node?.id;

// Whether two clicks were on the same: the node with this id, a line, or beside both. The objects may be others by then
const areOnOne = (a: Under, b: Under): boolean =>
  a.edge && b.edge
    ? isSameEdge(a.edge, b.edge)
    : idOf(a) === idOf(b) && a.edge === b.edge;

/**
 * Makes the application's clicks of what the drawing library tells. The library calls any second release within its
 * time a double click, also after a drag and on another node, and zooms. All goes by what was pressed, and by where that
 * was in the window: what the application shows of it may have moved the drawing since
 */
export class Pointer {
  readonly #handlers: Handlers;
  #at: Place = { x: 0, y: 0 };
  #under: Under = {};
  #isAgain = false;
  // What the last press has clicked, and the one before it
  #clicked: Under | undefined;
  #before: Under | undefined;

  constructor(handlers: Handlers) {
    this.#handlers = handlers;
  }

  /** `at` is in the window */
  press(at: Place, under: Under): void {
    this.#at = at;
    if (!this.#isAgain) {
      this.#under = under;
      this.#before = this.#clicked;
    }
    this.#isAgain = false;
    this.#clicked = undefined;
  }

  /** The press that was told last is told once more: it is one */
  again(): void {
    this.#isAgain = true;
  }

  /** What was pressed, as it is by now. Nothing, if it is a node or an edge that has gone since */
  get pressed(): Under | undefined {
    const { now } = this.#under;
    return now ? now() : this.#under;
  }

  /** Since the press, by so much that it is no click */
  hasMoved({ x, y }: Place): boolean {
    return Math.hypot(x - this.#at.x, y - this.#at.y) > STILL;
  }

  /** The pointer was let go where it was pressed */
  click(event: Click): void {
    const on = this.pressed;
    if (!on) return;
    this.#clicked = on;
    const how = { additive: isAdditive(event) };
    if (on.node) this.#handlers.click(on.node, how);
    else if (on.edge) this.#handlers.edge?.(on.edge, how);
    else this.#handlers.background();
  }

  /** The same for the second time. `keep` stops the zoom */
  double(event: Click, keep: () => void): void {
    this.click(event);
    if (!this.#isSecond() || this.#tellDouble(event)) keep();
  }

  #isSecond(): boolean {
    const [now, before] = [this.#clicked, this.#before];
    return !!now && !!before && areOnOne(now, before);
  }

  // Answers whether the application listens
  #tellDouble(event: Click): boolean {
    const node = this.pressed?.node;
    return (
      node !== undefined &&
      this.#handlers.dblclick(node, { additive: isAdditive(event) })
    );
  }
}
