// Where the button over the current node is put, and how large it is.
import type { Drawing } from "./drawing-types.ts";
import type { Place } from "./layout/place.ts";

// The least size of the button, and how far it reaches beyond its node, in pixels
const LEAST = 24;
const BEYOND = 5;

// Around a box, or else around the node's circle
function sidesOf(drawing: Drawing, id: string) {
  const around = drawing.sides?.(id);
  const across = 2 * drawing.radius(id);
  const { width, height } = around ?? { width: across, height: across };
  const least = (side: number) => Math.max(LEAST, side + 2 * BEYOND);
  const isBox = around !== undefined;
  return { width: least(width), height: least(height), isBox };
}

/** Its middle over the node's, or at the edge of `within` that is nearest to it */
export function putButton(
  button: HTMLElement,
  { clientWidth, clientHeight }: HTMLElement,
  { x, y }: Place,
  {
    drawing,
    id,
    isScrolled,
  }: {
    readonly drawing: Drawing;
    readonly id: string;
    /** The page scrolls to it too, where the drawing is only partly in the window */
    readonly isScrolled: boolean;
  },
): void {
  const { width, height, isBox } = sidesOf(drawing, id);
  const at = (value: number, side: number, own: number) =>
    `${Math.min(Math.max(value, 0), side) - own / 2}px`;
  // The ring has corners as the box has, and is round around a dot
  button.style.borderRadius = isBox ? "8px" : "";
  button.style.width = `${width}px`;
  button.style.height = `${height}px`;
  button.style.left = at(x, clientWidth, width);
  button.style.top = at(y, clientHeight, height);
  if (isScrolled)
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
}
