import type { DrawingEvents } from "./drawing.ts";
import type { DrawnGraph } from "./graph.ts";
import type { Place } from "./layout/place.ts";
import type { Positions } from "./layout/positions.ts";

/**
 * A node that is dragged. It is known by its id, because the graph may change under the pointer, and it keeps its
 * distance to the pointer. The drag ends when the node is gone or the graph is laid out anew.
 */
export class Drag {
  readonly id: string;
  readonly #positions: Positions;
  readonly #layout: number;
  readonly #offset: Place;

  constructor(positions: Positions, id: string, pointer: Place) {
    this.id = id;
    this.#positions = positions;
    this.#layout = positions.layout;
    const { x, y } = positions.of(id) ?? pointer;
    this.#offset = { x: x - pointer.x, y: y - pointer.y };
  }

  /** The node's new place, if it still has one */
  to(pointer: Place): Place | undefined {
    if (this.#positions.layout !== this.#layout) return undefined;
    const place = {
      x: pointer.x + this.#offset.x,
      y: pointer.y + this.#offset.y,
    };
    return this.#positions.move(this.id, place) ? place : undefined;
  }
}

// So many pixels a hand slips in a click
const SLIP = 3;

/**
 * What the pointer holds in the drawing library. Sigma (4.1.2) ends a drag when the node leaves the graph that it shows,
 * but not when it is given a graph without it: it would hover the node still, and throw when it draws that
 */
export class Held {
  #key: string | undefined;
  // The node is gone, and without it the view would go along with the pointer
  #isEmpty = false;
  #from: Place | undefined;

  /** The place is on the screen */
  take(key: string, { x, y }: Place): void {
    this.#key = key;
    this.#from = { x, y };
  }

  /**
   * `move` is done once the pointer has been further from where it took the node than in a click: a node that is only
   * clicked would otherwise be held to its place as the graph grows
   */
  drag({ x, y }: Place, move: () => void): void {
    const from = this.#from;
    if (from && Math.hypot(x - from.x, y - from.y) <= SLIP) return;
    this.#from = undefined;
    move();
  }

  lift(): void {
    this.#key = undefined;
    this.#isEmpty = false;
  }

  /** Another press, also where the browser has not told that the last one was lifted. A second finger drags on */
  press(): void {
    this.#isEmpty = false;
  }

  move(event: { preventSigmaDefault(): void }): void {
    if (this.#isEmpty) event.preventSigmaDefault();
  }

  /** To be called before `next` is shown in place of `shown` */
  leave(
    shown: Pick<DrawnGraph, "dropNode">,
    next: Pick<DrawnGraph, "hasNode">,
  ): void {
    if (this.#key === undefined || next.hasNode(this.#key)) return;
    shown.dropNode(this.#key);
    this.#key = undefined;
    this.#isEmpty = true;
  }
}

/** Follows the drags of a drawing, one at a time; `put` moves a node that is drawn */
export function dragging(
  positions: Positions,
  put: (id: string, place: Place) => void,
): Pick<DrawingEvents, "onDragStart" | "onDrag"> {
  let drag: Drag | undefined;
  return {
    onDragStart(node, at, cancel) {
      drag = node && new Drag(positions, node.id, at);
      if (!drag) cancel();
    },
    onDrag(node, at) {
      const place = node && drag?.to(at);
      if (place) put(node.id, place);
    },
  };
}
