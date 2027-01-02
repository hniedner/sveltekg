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

const SIDES = ["offsetWidth", "offsetHeight"] as const;

function resize(sigma: Library, { width, height }: Sides): void {
  const element = sigma.getContainer();
  SIDES.forEach((side, i) => {
    const value = [width, height][i];
    Object.defineProperty(element, side, { value, configurable: true });
  });
  apart.add(element);
  sigma.resize(true);
}

function putBack(sigma: Library): void {
  const element = sigma.getContainer();
  SIDES.forEach((side) => Reflect.deleteProperty(element, side));
  apart.delete(element);
  sigma.resize(true);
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
    const undo: (() => void)[] = [];
    const back = () => {
      undo.reverse().forEach((put) => put());
      sight();
    };
    const see = (sides: Sides) => {
      undo.push(() => putBack(sigma));
      resize(sigma, sides);
      undo.push(show(places));
    };
    try {
      const plain = sidesAt(box, []);
      see(plain);
      const names = ends(1).filter(({ from }) => from <= 1);
      const all = sidesAt(box, names);
      if (all.width > plain.width || all.height > plain.height) {
        undo
          .splice(0)
          .reverse()
          .forEach((put) => put());
        see(all);
      }
      sight();
      return back;
    } catch (error) {
      back();
      throw error;
    }
  };
