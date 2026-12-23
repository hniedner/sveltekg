import type { Cover } from "./names/choice.ts";

// What takes more than this of the view is no part beside the graph
const SHARE = 0.5;

/** What lies over the drawing: the buttons and the parts that the application puts there, from its top left */
export function coversOf(drawing: HTMLElement): Cover[] {
  const stage = drawing.closest(".skg-stage");
  const view = drawing.getBoundingClientRect();
  return [...(stage?.children ?? [])]
    .filter((part) => !part.contains(drawing) && part.role !== "menu")
    .map((part) => part.getBoundingClientRect())
    .filter(({ width, height }) => width * height > 0)
    .filter(
      ({ width, height }) => width * height < SHARE * view.width * view.height,
    )
    .map(({ x, y, width, height }) => ({
      ...{ width, height },
      x: x - view.x,
      y: y - view.y,
    }));
}
