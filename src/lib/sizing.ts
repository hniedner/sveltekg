// The size of the view: a page may hide it, and open it in steps.
import { UNSEEN, type Seen } from "./layout/seen.js";

type Size = Seen["view"];

// For how long a size stays before anything is made for it, in milliseconds
const CALM = 150;

/** Tells of each change of a size, and of the last one of several in a row. What it returns ends that */
export function hearSizes(
  elements: readonly HTMLElement[],
  heard: { readonly each?: () => void; readonly calm: () => void },
): () => void {
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const observer = new ResizeObserver(() => {
    heard.each?.();
    clearTimeout(waiting);
    waiting = setTimeout(heard.calm, CALM);
  });
  elements.forEach((element) => observer.observe(element));
  return () => {
    observer.disconnect();
    clearTimeout(waiting);
  };
}

const isOther = (one: Size, other: Size) =>
  one.width !== other.width || one.height !== other.height;

function sizeOf(element: HTMLElement): Size | undefined {
  const { clientWidth: width, clientHeight: height } = element;
  return width > 0 && height > 0 ? { width, height } : undefined;
}

const NONE: Size = { width: 0, height: 0 };
const orUsual = (size: Size) => (size === NONE ? UNSEEN.view : size);

/**
 * The element's size for a layout. One from scratch is for the size of now, and if that does not stay, or there is none
 * yet, for no longer than until a size is at rest: `again` hears of that. A graph that has grown keeps to the size that
 * was at rest, also while the element is hidden or on its way to another one
 */
export function sizing(element: HTMLElement, again: () => void) {
  let rest: Size | undefined;
  // For which the graph was laid out while it was not at rest
  let passing: Size | undefined;
  const isAtRest = (size: Size) => rest !== undefined && !isOther(rest, size);
  const end = hearSizes([element], {
    calm() {
      const size = sizeOf(element);
      if (!size) return;
      const isDue = passing !== undefined && isOther(passing, size);
      rest = size;
      passing = undefined;
      if (isDue) again();
    },
  });
  return {
    anew(this: void): Size {
      const size = sizeOf(element) ?? rest ?? NONE;
      passing = isAtRest(size) ? undefined : size;
      return orUsual(size);
    },
    grown: (): Size => orUsual(rest ?? sizeOf(element) ?? NONE),
    end,
  };
}
