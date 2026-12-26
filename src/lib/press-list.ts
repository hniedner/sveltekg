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

type Fence = readonly [WebGL2RenderingContext, WebGLSync | null];

// What the drawings in here have yet to do: in software it may take seconds after the page has ordered it, and the page's
// own picture waits for it
const fencesIn = (view: Element): Fence[] =>
  [...view.querySelectorAll("canvas")].flatMap((canvas) => {
    const gl = canvas.getContext("webgl2");
    if (!gl) return [];
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return [[gl, fence] as const];
  });

// One that is lost has nothing more to do
const isDone = ([gl, fence]: Fence): boolean =>
  !fence ||
  gl.isContextLost() ||
  gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;

/** From when on what is seen is what there is, by the time of events */
export class Seen {
  #since = -Infinity;
  #frame = 0;

  get since(): number {
    return this.#since;
  }

  /**
   * What had the focus in this element is another thing by now, which nobody sees before there is a picture of it: when the
   * drawings have done what they had to by the next frame, and by the one after that, since the view may go to its place
   */
  changed(element: Element): void {
    this.#since = Infinity;
    const view = element.closest(".skg") ?? element;
    const wait = (times: number) =>
      this.#next(() => {
        const fences = fencesIn(view);
        const look = () => {
          if (!fences.every(isDone)) this.#next(look);
          else if (times > 1) wait(times - 1);
          else this.#since = performance.now();
        };
        this.#next(look);
      });
    wait(2);
  }

  #next(then: () => void): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(then);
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
