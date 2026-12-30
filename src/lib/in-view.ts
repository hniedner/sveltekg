// What of the labels is in view, on the screen.
import type { Place } from "./layout/place.ts";
import type { Sides } from "./names/choice.ts";

// Between a label and the edge of the view
const FREE = 4;

const isNear = (at: number, reach: number, long: number) =>
  at + reach > 0 && at - reach < long;

/** Whether some of a box around a place is in view */
export const isIn = (
  { x, y }: Place,
  { width, height }: Sides,
  w = 0,
  h = 0,
): boolean => isNear(x, w / 2, width) && isNear(y, h / 2, height);

/** Whether a place, if there is one, is in view in an element */
export const isWithin = (
  at: Place | undefined,
  { clientWidth: width, clientHeight: height }: Element,
): boolean => at !== undefined && isIn(at, { width, height });

const within = (at: number, long: number, view: number): number => {
  const half = FREE + long / 2;
  return 2 * half > view ? at : Math.min(view - half, Math.max(half, at));
};

/** The nearest place at which all of a box is in view, where it has room there */
export const inside = (
  { x, y }: Place,
  { width, height }: Sides,
  w: number,
  h: number,
): Place => ({ x: within(x, w, width), y: within(y, h, height) });

/** The widest that has room there */
export const roomIn = ({ width }: Sides): number => width - 2 * FREE;
