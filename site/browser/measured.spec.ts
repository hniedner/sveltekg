// The names are as wide as the layout has taken them for, in the language and the spacing of the page: what a canvas
// measures goes by both, in some browsers, where the canvas is in the page.
import { expect, test } from "@playwright/test";
import { openProps } from "./props.ts";

// Run in the page before it opens: notes how wide each text has been found, by its font
function recordWidths() {
  const { prototype } = CanvasRenderingContext2D;
  const found = new Map<string, Set<string>>();
  const measure: (text: string) => TextMetrics = Reflect.get(
    prototype,
    "measureText",
  );
  prototype.measureText = function (text) {
    const size = measure.call(this, text);
    const key = `${this.font}: ${text}`;
    const widths = found.get(key) ?? new Set();
    found.set(key, widths.add(size.width.toFixed(2)));
    return size;
  };
  Object.assign(window, {
    unlike: () =>
      [...found]
        .filter(([, widths]) => widths.size > 1)
        .map(([key, widths]) => `${key} ${[...widths].join(" ")}`),
  });
}

for (const [what, lang, field, value] of [
  ["in a page in Japanese", "ja", "font-family", "sans-serif"],
  ["with letters set apart", "en", "letter-spacing", "1px"],
])
  test(`names are as wide where they are laid out as where they are written: ${what}`, async ({
    page,
  }) => {
    await page.addInitScript(recordWidths);
    await page.addInitScript(
      ([lang, field, value]) =>
        // Before the scripts of the page
        document.addEventListener("readystatechange", () => {
          document.documentElement.lang = lang;
          document.body.style.setProperty(field, value);
        }),
      [lang, field, value],
    );
    await openProps(page, "layout=hierarchy&shape=twoParents&size=30");
    const unlike = await page.evaluate(() =>
      (window as unknown as { unlike(): string[] }).unlike(),
    );
    expect(unlike).toEqual([]);
  });
