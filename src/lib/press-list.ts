// Lists whose entries act, and may change while one of them is pressed.
import { isAct } from "./focus.js";
const ENTRY = "button, [role=option]";
// A browser sends the click of a finger that is lifted within this time, in milliseconds
const SOON = 500;

const entryOf = (event: Event): Element | null => {
  const [target] = event.composedPath();
  return target instanceof Element ? target.closest(ENTRY) : null;
};

/**
 * Has a click in the list count only for the entry that was pressed. That of a finger goes to what is under it when it is
 * lifted, which may have come there meanwhile. A click without a press is a key's or assistive technology's
 */
export function pressedOnly(list: Element): () => void {
  let pressed: Element | null | undefined;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const { ownerDocument: page } = list;
  const down = (event: Event) => {
    clearTimeout(waiting);
    pressed = entryOf(event);
  };
  const up = () => {
    waiting = setTimeout(() => (pressed = undefined), SOON);
  };
  const click = (event: Event) => {
    const isOther = pressed !== undefined && pressed !== entryOf(event);
    if (!isOther || (event as MouseEvent).detail === 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const ENDS = ["pointerup", "pointercancel"];
  page.addEventListener("pointerdown", down, true);
  for (const end of ENDS) page.addEventListener(end, up, true);
  list.addEventListener("click", click, true);
  return () => {
    clearTimeout(waiting);
    page.removeEventListener("pointerdown", down, true);
    for (const end of ENDS) page.removeEventListener(end, up, true);
  };
}

/** Has Enter count once while it is held */
export function actOnce(list: HTMLElement): void {
  list.addEventListener("keydown", (event) => {
    if (event.repeat && event.key === "Enter") event.preventDefault();
  });
}

/** From when on what is seen is what there is, by the time of events */
export class Seen {
  #since = -Infinity;
  #frame = 0;

  get since(): number {
    return this.#since;
  }

  /** What had the focus is another thing by now, which nobody sees before the page has had a picture since */
  changed(): void {
    this.#since = Infinity;
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(() => {
      this.#frame = requestAnimationFrame(() => {
        this.#since = performance.now();
      });
    });
  }
}

// Sooner nobody answers to what they see or hear, in milliseconds
const REACTION = 500;

/**
 * Whether a key is meant for the node that has the focus by now: not where the one before it has gone, before the user has
 * seen that, or has gone on
 */
export class Meaning {
  readonly #seen = new Seen();
  #isFree = true;
  #isMissed = false;
  #pressed = 0;

  /** What is handled now, which may have been pressed long ago on a busy page */
  hear({ timeStamp }: Event): void {
    this.#pressed = timeStamp;
  }

  get isMeant(): boolean {
    return this.#isFree || this.#pressed >= this.#seen.since + REACTION;
  }

  /** The node has gone, from under the focus or while that was elsewhere, as in its menu or in a dialog */
  gone(isHere: boolean): void {
    this.#isMissed = !isHere;
    if (!isHere) return;
    this.#isFree = false;
    this.#seen.changed();
  }

  /** The focus has come */
  arrive(): void {
    if (this.#isMissed) this.gone(true);
  }

  /** The graph has been out of sight until now */
  back(): void {
    if (!this.#isFree) this.#seen.changed();
  }

  /** An arrow key, if it was pressed since */
  step(): void {
    this.#isFree ||= this.#pressed >= this.#seen.since;
  }

  /** The pointer has chosen the node */
  choose(): void {
    this.#isFree = true;
    this.#isMissed = false;
  }
}

/** Has Enter and Space do nothing in the list where they were pressed before what is there was seen */
export const freshOnly =
  (seen: Seen) =>
  (list: HTMLElement): void => {
    let isStale = false;
    const hear = (event: KeyboardEvent) => {
      if (!isAct(event)) return;
      if (event.type === "keydown") isStale = event.timeStamp < seen.since;
      // A browser clicks with Space when it is let go
      if (isStale) event.preventDefault();
    };
    list.addEventListener("keydown", hear);
    list.addEventListener("keyup", hear);
  };
