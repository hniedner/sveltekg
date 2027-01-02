// The size of the view: a page may hide it, and open it in steps.
import { FRAMES, type Clock } from "./layout/settle.js";
import { UNSEEN, type Seen } from "./layout/seen.js";

type Size = Seen["view"];

// For how long a size stays before anything is made for it, in milliseconds
const CALM = 150;

function sizeOf(element: HTMLElement): Size | undefined {
  const { clientWidth: width, clientHeight: height } = element;
  return width > 0 && height > 0 ? { width, height } : undefined;
}

/**
 * Tells of each change of a size, before the browser shows it, and of the last one of several in a row. While the first
 * element is hidden it tells nothing, and of the size it has once it is shown. What it returns ends that
 */
export function hearSizes(
  elements: readonly [HTMLElement, ...HTMLElement[]],
  heard: { readonly each?: () => void; readonly calm: () => void },
): () => void {
  let forget = () => {};
  // Not in a page whose frames are longer than the time to wait: it is told of a size once in each. So one more is to come
  // that brings no other
  const wait = () => {
    const waiting = setTimeout(() => {
      forget = FRAMES.frame(() => {
        forget = FRAMES.frame(heard.calm);
      });
    }, CALM);
    forget = () => clearTimeout(waiting);
  };
  const observer = new ResizeObserver(() => {
    forget();
    if (!sizeOf(elements[0])) return;
    heard.each?.();
    wait();
  });
  elements.forEach((element) => observer.observe(element));
  return () => {
    observer.disconnect();
    forget();
  };
}

/**
 * Tells when the screen has more or fewer pixels to one of the page's: the user zooms the page, or moves the window to
 * another screen. What it returns ends that
 */
export function hearRatio(changed: () => void): () => void {
  let last = window.devicePixelRatio;
  let query: MediaQueryList;
  const look = () => {
    if (window.devicePixelRatio === last) return;
    last = window.devicePixelRatio;
    query.removeEventListener("change", look);
    follow();
    changed();
  };
  // There is no event for it, but the ratio of now ceases to be the one
  const follow = () => {
    query = matchMedia(`(resolution: ${last}dppx)`);
    query.addEventListener("change", look);
  };
  follow();
  window.addEventListener("resize", look);
  return () => {
    query.removeEventListener("change", look);
    window.removeEventListener("resize", look);
  };
}

/** The browser's frames while an element is seen. What is asked for while it is hidden comes once it is shown */
export const framesOf = (element: HTMLElement): Clock => ({
  now: FRAMES.now,
  frame(next) {
    if (sizeOf(element)) return FRAMES.frame(next);
    let cancel = () => observer.disconnect();
    const observer = new ResizeObserver(() => {
      if (!sizeOf(element)) return;
      observer.disconnect();
      cancel = FRAMES.frame(next);
    });
    observer.observe(element);
    return () => cancel();
  },
});

// By as much a picture is another one. For less, as where a scrollbar comes, it is no more than fitted into the view
const OTHER = 0.05;
const isFar = (one: number, other: number) =>
  Math.abs(one - other) >= OTHER * Math.max(one, other);
const isOther = (one: Size, other: Size) =>
  isFar(one.width, other.width) || isFar(one.height, other.height);

/** The height that layouts are told where the drawing takes that of its content: it depends on none of their answers */
export const LAID_FOR = 720;

/** Whether the drawing's height is its own, and no share of the place around the graph */
export const hasOwnHeight = (drawing: HTMLElement): boolean =>
  !getComputedStyle(drawing).getPropertyValue("--skg-own-share").includes("%");

const NONE: Size = { width: 0, height: 0 };
const orUsual = (size: Size) => (size === NONE ? UNSEEN.view : size);

/** What a size that has come to rest is another one than: that of the layout, and any in which something was drawn */
export interface Rested {
  readonly isLayout: boolean;
  readonly isDrawing: boolean;
}

/**
 * The element's size. A layout from scratch is for the size of now, and if that does not stay, or there is none, for no
 * longer than until one is at rest: `rested` hears of each. A graph that has grown keeps to the size that was at rest,
 * also while the element is hidden or on its way to another one. All cases: first-size.test.ts. `laidFor`: a height that
 * counts in place of the element's, which comes from the layout itself
 */
export function sizing(
  element: HTMLElement,
  rested: (than: Rested) => void,
  laidFor: () => number | undefined = () => undefined,
) {
  const sizeNow = () => {
    const size = sizeOf(element);
    const height = laidFor();
    return size && height !== undefined ? { ...size, height } : size;
  };
  let rest: Size | undefined;
  // For which the graph was laid out while the element was not at rest
  let passing: Size | undefined;
  // In which something was drawn meanwhile
  let drawn: Size[] = [];
  const isAtRest = (size: Size) => rest !== undefined && !isOther(rest, size);
  const isSeen = (size: Size) =>
    size !== NONE && rest !== undefined && !passing && drawn.length === 0;
  const end = hearSizes([element], {
    calm() {
      const size = sizeNow();
      if (!size) return;
      const than = {
        isLayout: passing !== undefined && isOther(passing, size),
        isDrawing: drawn.some((each) => isOther(each, size)),
      };
      [rest, passing, drawn] = [size, undefined, []];
      rested(than);
    },
  });
  return {
    anew(this: void): Size {
      const now = sizeNow();
      const size = now ?? rest ?? NONE;
      passing = now && isAtRest(now) ? undefined : size;
      // In the same step the application may yet give the element another size, as by an effect of its own
      queueMicrotask(() => {
        if (isOther(sizeNow() ?? size, size)) passing ??= size;
      });
      return orUsual(size);
    },
    grown: (): Size => orUsual(rest ?? sizeNow() ?? NONE),
    /** To be called when something was drawn. Answers whether it can be looked at in a size that stays */
    drew(this: void): boolean {
      const size = sizeNow() ?? NONE;
      if (isSeen(size)) return true;
      // Each once: a graph may change for long while it is hidden
      if (!drawn.some((each) => !isOther(each, size))) drawn.push(size);
      return false;
    },
    end,
  };
}
