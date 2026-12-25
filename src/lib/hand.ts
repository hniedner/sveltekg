import type { Place } from "./layout/place.ts";
import { pointOf } from "./menu-press.js";
import { STILL } from "./pointer.js";
import type { View } from "./view.ts";

type Told = MouseEvent | TouchEvent;

// They move the view however little each does
const areTwo = (event: Told) => "touches" in event && event.touches.length > 1;
const isOtherButton = (event: Told) => "button" in event && event.button !== 0;
// Of a button that was let go elsewhere no browser may have told
const isUp = (event: Told) => "buttons" in event && event.buttons === 0;

/** The button or the finger on a drawing, whose view is the user's from where it has moved too far for a click */
export class Hand {
  readonly #view: Pick<View, "press" | "lift" | "leave">;
  // Where in the window it came down
  #from: Place | undefined;
  #isDrag = false;

  constructor(view: Pick<View, "press" | "lift" | "leave">) {
    this.#view = view;
  }

  press(event: Told): void {
    if (isOtherButton(event)) return;
    this.#from = pointOf(event);
    this.#isDrag = false;
    this.#view.press();
  }

  /** Each move of a drag: the view may have been sent elsewhere meanwhile */
  move(event: Told): void {
    if (isUp(event)) return this.lift();
    this.#isDrag ||= areTwo(event) || this.#isFar(event);
    if (this.#isDrag) this.#view.leave();
  }

  lift(): void {
    if (this.#from) this.#view.lift();
    this.#from = undefined;
    this.#isDrag = false;
  }

  /**
   * By the browser's own events: the drawing library (sigma 4.1.2) tells of the first button alone that it was let go, and
   * of the last of several fingers not. After the library, which may have the view move on
   */
  listen(until: AbortSignal): void {
    const on = { signal: until };
    for (const name of ["pointerup", "pointercancel"] as const)
      window.addEventListener(
        name,
        ({ pointerType }) => pointerType !== "touch" && this.lift(),
        on,
      );
    for (const name of ["touchend", "touchcancel"] as const)
      window.addEventListener(
        name,
        ({ touches }) => touches.length === 0 && this.lift(),
        on,
      );
  }

  #isFar(event: Told): boolean {
    if (!this.#from) return false;
    const { x, y } = pointOf(event);
    return Math.hypot(x - this.#from.x, y - this.#from.y) > STILL;
  }
}
