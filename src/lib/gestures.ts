// Whose the wheel and the fingers on the drawing are: the drawing's, or first the page's around it, which scrolls by
// them. A pen is as a finger there.
import type { Touches } from "./pinch.ts";
import type { View } from "./view.ts";

// What the library does by itself after a drag and a double click or tap: milliseconds, and how many times its last step
// the view runs on
const MOVING = {
  inertiaRatio: 3,
  inertiaDuration: 200,
  doubleClickZoomingDuration: 200,
};
// Where nothing is to glide. In no time alone the view would jump on. Not `zoomDuration`, for the wheel: by that the
// library also leaves out events that come too fast
const STILL: typeof MOVING = {
  inertiaRatio: 0,
  inertiaDuration: 0,
  doubleClickZoomingDuration: 0,
};

/** What the drawing library is told */
export interface Settings extends Readonly<typeof MOVING> {
  readonly gestureTarget: "graph" | "shared";
  readonly enableNodeDrag: boolean;
}

/** An event of the drawing library's, with the browser's own */
interface Told {
  readonly original: MouseEvent | TouchEvent;
  preventSigmaDefault(): void;
}

const isSame = (one: Settings, other: Settings) =>
  one.gestureTarget === other.gestureTarget &&
  one.enableNodeDrag === other.enableNodeDrag &&
  one.inertiaRatio === other.inertiaRatio;

const isPlainWheel = ({ type, ctrlKey, metaKey }: MouseEvent | TouchEvent) =>
  type === "wheel" && !ctrlKey && !metaKey;
const isOneFinger = (event: MouseEvent | TouchEvent) =>
  "touches" in event && event.touches.length === 1;
const isPen = (event: MouseEvent | TouchEvent) =>
  "pointerType" in event && event.pointerType === "pen";
const isPages = (event: MouseEvent | TouchEvent) =>
  [isPlainWheel, isOneFinger, isPen].some((is) => is(event));

export class Gestures {
  readonly #tell: (settings: Settings) => void;
  readonly #isStill: () => boolean;
  #told: Settings | undefined;
  #isShared = false;
  #isDraggable = true;
  #isMouse = true;

  /** `isStill`: whether the view is not to glide, by now */
  constructor(tell: (settings: Settings) => void, isStill: () => boolean) {
    this.#tell = tell;
    this.#isStill = isStill;
  }

  /** From the next gesture on */
  choose(gestures: "drawing" | "shared", draggable: boolean): void {
    this.#isShared = gestures === "shared";
    this.#isDraggable = draggable;
    this.#update();
  }

  /**
   * To be called when a pointer comes down, before the library hears of it: with a node under a finger it would keep the
   * page from scrolling, to drag that. A node under another button of the mouse it would keep for the next finger. Whether
   * the view may glide is asked here too, before each drag and double click
   */
  pointer({
    pointerType,
    button,
  }: Pick<PointerEvent, "pointerType" | "button">): void {
    this.#isMouse = pointerType === "mouse" && button === 0;
    this.#update();
  }

  get #settings(): Settings {
    const glide = this.#isStill() ? STILL : MOVING;
    return this.#isShared
      ? {
          ...glide,
          gestureTarget: "shared",
          enableNodeDrag: this.#isDraggable && this.#isMouse,
        }
      : {
          ...glide,
          gestureTarget: "graph",
          enableNodeDrag: this.#isDraggable,
        };
  }

  // Only of a change: the library goes through the whole graph for it
  #update(): void {
    const settings = this.#settings;
    if (this.#told && isSame(this.#told, settings)) return;
    this.#told = settings;
    this.#tell(settings);
  }

  #isPages(original: MouseEvent | TouchEvent): boolean {
    return this.#isShared && isPages(original);
  }

  /** `view` hears of a movement that is for it. The library does nothing with any other, nor hints at what would be */
  take(event: Told, view: () => void): void {
    if (this.#isPages(event.original)) event.preventSigmaDefault();
    else view();
  }

  /** The same of a press, which may yet be a tap in any case. Answers whether it may yet be the page's */
  hold({ original }: Pick<Told, "original">, view: () => void): boolean {
    const isPages = this.#isPages(original);
    if (!isPages) view();
    return isPages;
  }

  /** The same of fingers. One that came down beside the drawing has told of no press that would have taken the view */
  fingers(
    event: Told & Touches,
    { leave, pinch }: Pick<View, "leave" | "pinch">,
  ): void {
    this.take(event, () => {
      if (this.#isShared && !event.sigmaDefaultPrevented) leave();
      pinch(event);
    });
  }

  /** By a second tap the library zooms, unless it is told not to */
  double(
    { sigmaDefaultPrevented }: { readonly sigmaDefaultPrevented: boolean },
    view: () => void,
  ): void {
    if (!sigmaDefaultPrevented) view();
  }
}
