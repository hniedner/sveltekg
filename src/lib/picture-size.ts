// The whole of a graph of boxes in the size that it has at 1:1, for the moment that its picture takes. The element itself
// keeps its size, so the page is not laid out anew and nobody hears of it: what the drawing library reads is another one.
import type { boxOf, Places } from "./layout/place.ts";
import { sidesAt, type End, type Sides } from "./room.js";

const apart = new WeakSet<HTMLElement>();

/** Whether the drawing is in such a size by now, where nothing of the page lies over it */
export const isApart = (drawing: HTMLElement): boolean => apart.has(drawing);

interface Library {
  getContainer(): HTMLElement;
  resize(force: boolean): unknown;
}

/** Takes all of these steps, also where one of them fails */
export function inTurn([step, ...others]: readonly (() => unknown)[]): void {
  try {
    step?.();
  } finally {
    if (others.length > 0) inTurn(others);
  }
}

/** Takes steps of which each answers with what undoes it, and answers so for all. Where one fails those before it are undone */
export function undoable(...steps: readonly (() => () => unknown)[]) {
  const undo: (() => unknown)[] = [];
  const back = () => inTurn(undo.reverse());
  try {
    for (const step of steps) undo.push(step());
  } catch (error) {
    back();
    throw error;
  }
  return back;
}

/** The library asks the window for it each time it draws */
export function withRatio<Answer>(ratio: number, act: () => Answer): Answer {
  const own = Object.getOwnPropertyDescriptor(window, "devicePixelRatio")!;
  Object.defineProperty(window, "devicePixelRatio", {
    value: ratio,
    configurable: true,
  });
  try {
    return act();
  } finally {
    Object.defineProperty(window, "devicePixelRatio", own);
  }
}

const SIDES = ["offsetWidth", "offsetHeight"] as const;
// Until it is known how many pixels can be drawn the canvas has next to none: nothing is drawn on it by then
const HARDLY = 1 / 64;

function resize(sigma: Library, { width, height }: Sides): () => void {
  const element = sigma.getContainer();
  SIDES.forEach((side, i) => {
    const value = [width, height][i];
    Object.defineProperty(element, side, { value, configurable: true });
  });
  apart.add(element);
  return () => {
    SIDES.forEach((side) => Reflect.deleteProperty(element, side));
    apart.delete(element);
    sigma.resize(true);
  };
}

interface Sees {
  readonly isScaled: () => boolean;
  /** All of these places with their boxes */
  readonly bounds: (places: Places) => ReturnType<typeof boxOf>;
}

/**
 * Shows the whole at 1:1 until what it returns is called, or answers with nothing for a graph without a box. `show`: the
 * whole as large as the drawing has room for it; `ends`: where the names end that show at a zoom; `sight` is to be called
 * before all is drawn larger or smaller
 */
export const atFullSize =
  (
    sigma: Library,
    { isScaled, bounds }: Sees,
    show: (places: Places) => () => void,
    ends: (zoom: number) => readonly End[],
    sight: () => unknown,
  ) =>
  (places: Places): (() => void) | undefined => {
    if (!isScaled()) return undefined;
    const box = bounds(places);
    const plain = sidesAt(box, []);
    const see = (sides: Sides) =>
      undoable(
        () => resize(sigma, sides),
        () => {
          withRatio(HARDLY, () => sigma.resize(true));
          return () => undefined;
        },
        () => show(places),
      );
    // In the plain size, where the names are to be chosen
    const withNames = () => {
      const back = see(plain);
      try {
        return sidesAt(
          box,
          ends(1).filter(({ from }) => from <= 1),
        );
      } finally {
        back();
      }
    };
    return undoable(
      // The last to be called
      () => sight,
      () => see(withNames()),
      () => {
        sight();
        return () => undefined;
      },
    );
  };
