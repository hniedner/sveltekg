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
