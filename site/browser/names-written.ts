// What the drawing has written on its canvas.
import type { Page } from "@playwright/test";

/** Run in the page before it opens: the lines of names that are on the drawing's canvas now */
export function hearNames() {
  // Each line with where it was written, in the pixels of the canvas
  let names = new Map<string, string>();
  const { prototype } = CanvasRenderingContext2D;
  const own = {
    clear: Reflect.get(prototype, "clearRect") as () => void,
    fill: Reflect.get(prototype, "fillText") as () => void,
  };
  prototype.clearRect = function (...asks) {
    names = new Map();
    Reflect.apply(own.clear, this, asks);
  };
  prototype.fillText = function (text, ...asks) {
    const [x, y] = asks as number[];
    const to = this.getTransform();
    names.set(
      text,
      `${Math.round(to.a * x + to.e)},${Math.round(to.d * y + to.f)}`,
    );
    Reflect.apply(own.fill, this, [text, ...asks]);
  };
  Object.assign(window, {
    names: () => [...names.keys()],
    places: () => Object.fromEntries(names),
  });
}

/** Each line of the names that are written now, once */
export const linesOf = (page: Page) =>
  page.evaluate(() => (window as unknown as { names(): string[] }).names());

/** Where each line of the names is written now */
export const placesOf = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { places(): Record<string, string> }).places(),
  );
