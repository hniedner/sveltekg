// What the guide says of the height that `radial` needs for its names, in the browser's own fonts.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// The page's policy allows no style of the test's own but by script
const give = (page: Page, letters: number, height: number) =>
  page.evaluate(
    ([letters, height]) => {
      const { style } = document.querySelector("main")!;
      style.setProperty("font-size", `${letters}px`);
      style.setProperty("--skg-height", `${height}px`);
      style.setProperty("width", "800px");
    },
    [letters, height],
  );

// Run in the page before it opens: the names that are on the drawing's canvas now
function countNames() {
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
  Object.assign(window, { names: () => names.size });
}

const written = (page: Page) =>
  page.evaluate(() => (window as unknown as { names(): number }).names());

test("the height that the guide names for radial has every name written, and smaller letters need less", async ({
  page,
}) => {
  const guide = readFileSync("docs/guide.md", "utf8").replace(/\s+/g, " ");
  expect(guide.match(/With letters of 16 pixels[^.]*\./)?.[0]).toBe(
    "With letters of 16 pixels allow 80 pixels and 7 more for each neighbour, so 360 for 40 of them, and with letters of 12 pixels 80 and 6 more for each, so 320.",
  );
  await page.addInitScript(countNames);
  await page.goto("/?case=radial-room");
  const drawing = page.getByRole("img", { name: /^Room: / });
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  await give(page, 16, 360);
  await expect.poll(() => written(page)).toBe(43);
  await give(page, 16, 300);
  await expect.poll(() => written(page)).toBeLessThan(33);
  await give(page, 12, 320);
  await expect.poll(() => written(page)).toBe(43);
});
