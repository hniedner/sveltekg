import type { Place } from "./layout/place.ts";
import { pointOf } from "./menu-press.js";
import { STILL } from "./pointer.js";
import type { View } from "./view.ts";

type Told = MouseEvent | TouchEvent;

// Which move the view however little each does
const areTwo = (event: Told) => "touches" in event && event.touches.length > 1;

/** The button or the finger on a drawing, whose view is the user's from where it has moved too far for a click */
export class Hand {
  readonly #view: Pick<View, "press" | "lift" | "leave">;
  // Where in the window it came down, until it has left that
  #from: Place | undefined;

  constructor(view: Pick<View, "press" | "lift" | "leave">) {
    this.#view = view;
  }

  press(event: Told): void {
    this.#from = pointOf(event);
    this.#view.press();
  }

  move(event: Told): void {
    if (!areTwo(event) && !this.#isDrag(event)) return;
    this.#from = undefined;
    this.#view.leave();
  }

  #isDrag(event: Told): boolean {
    if (!this.#from) return false;
    const { x, y } = pointOf(event);
    return Math.hypot(x - this.#from.x, y - this.#from.y) > STILL;
  }

  lift(event: Told): void {
    // Another finger is still down
    if ("touches" in event && event.touches.length > 0) return;
    this.#from = undefined;
    this.#view.lift();
  }
}
