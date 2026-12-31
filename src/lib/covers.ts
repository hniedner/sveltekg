import type { Cover } from "./names/choice.ts";

// What takes more than this of the view is no part beside the graph
const SHARE = 0.5;

const placeIn = (view: DOMRect, { x, y, width, height }: DOMRect): Cover => ({
  ...{ width, height },
  x: x - view.x,
  y: y - view.y,
});

/** The graph's own buttons, where they lie over the drawing */
export function buttonsOver(drawing: HTMLElement): Cover | undefined {
  const buttons = drawing
    .closest(".skg-stage")!
    .querySelector(":scope > .skg-controls");
  if (!buttons) return undefined;
  const view = drawing.getBoundingClientRect();
  return placeIn(view, buttons.getBoundingClientRect());
}

/** What lies over the drawing: the buttons and the parts that the application puts there, from its top left */
export function coversOf(drawing: HTMLElement): Cover[] {
  const stage = drawing.closest(".skg-stage")!;
  const view = drawing.getBoundingClientRect();
  return [...stage.children]
    .filter((part) => !part.contains(drawing) && part.role !== "menu")
    .map((part) => part.getBoundingClientRect())
    .filter(({ width, height }) => width * height > 0)
    .filter(
      ({ width, height }) => width * height < SHARE * view.width * view.height,
    )
    .map((part) => placeIn(view, part));
}
