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

/**
 * The element's size for a layout: as it was at rest, also while it is hidden or on its way to another one. `first`
 * hears of its first size at rest, if the graph was laid out for another one or for none
 */
export function sizing(element: HTMLElement, first: () => void) {
  let rest: Size | undefined;
  let used: Size | undefined;
  let isUnseen = false;
  const isDue = (size: Size) =>
    !rest && (isUnseen || (used !== undefined && isOther(used, size)));
  const end = hearSizes([element], {
    calm() {
      const size = sizeOf(element);
      if (!size) return;
      const isFirst = isDue(size);
      rest = size;
      isUnseen = false;
      if (isFirst) first();
    },
  });
  return {
    now(this: void): Size {
      const size = rest ?? sizeOf(element);
      isUnseen ||= !size;
      used = size ?? UNSEEN.view;
      return used;
    },
    /** The graph was laid out without a size and will be again: what was asked for meanwhile is to be done after that */
    isUnseen: () => isUnseen,
    end,
  };
}
