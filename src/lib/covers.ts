import type { Cover } from "./names/choice.ts";
import { isApart } from "./picture-size.js";
import { scaleOf } from "./scaled.js";

// What takes more than this of the view is no part beside the graph
const SHARE = 0.5;

// In the drawing's own pixels, also where the page shows it at another scale
function placeIn(drawing: HTMLElement, part: DOMRect): Cover {
  const [view, scale] = [drawing.getBoundingClientRect(), scaleOf(drawing)];
  return {
    x: (part.x - view.x) / scale.x,
    y: (part.y - view.y) / scale.y,
    width: part.width / scale.x,
    height: part.height / scale.y,
  };
}

/** The graph's own buttons, where they lie over the drawing */
export function buttonsOver(drawing: HTMLElement): Cover | undefined {
  if (isApart(drawing)) return undefined;
  const buttons = drawing
    .closest(".skg-stage")!
    .querySelector(":scope > .skg-controls");
  if (!buttons) return undefined;
  return placeIn(drawing, buttons.getBoundingClientRect());
}

/** What lies over the drawing: the buttons and the parts that the application puts there, from its top left */
export function coversOf(drawing: HTMLElement): Cover[] {
  if (isApart(drawing)) return [];
  const stage = drawing.closest(".skg-stage")!;
  const view = drawing.getBoundingClientRect();
  return [...stage.children]
    .filter((part) => !part.contains(drawing) && part.role !== "menu")
    .map((part) => part.getBoundingClientRect())
    .filter(({ width, height }) => width * height > 0)
    .filter(
      ({ width, height }) => width * height < SHARE * view.width * view.height,
    )
    .map((part) => placeIn(drawing, part));
}
