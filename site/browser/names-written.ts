// What the drawing has written on its canvas.
import type { Page } from "@playwright/test";

/** Run in the page before it opens: the lines of names that are on the drawing's canvas now */
export function hearNames() {
  let names = new Set<string>();
  const { prototype } = CanvasRenderingContext2D;
  const own = {
    clear: Reflect.get(prototype, "clearRect") as () => void,
    fill: Reflect.get(prototype, "fillText") as () => void,
  };
  prototype.clearRect = function (...asks) {
    names = new Set();
    Reflect.apply(own.clear, this, asks);
  };
  prototype.fillText = function (text, ...asks) {
    names.add(text);
    Reflect.apply(own.fill, this, [text, ...asks]);
  };
  Object.assign(window, { names: () => [...names] });
}

/** Each line of the names that are written now, once */
export const linesOf = (page: Page) =>
  page.evaluate(() => (window as unknown as { names(): string[] }).names());
