// Boxes and what is beside them: names, lines, dots, the edge of the view and the keyboard's ring, on a page of
// synthetic data (site/src/BoxesMet.svelte). The box itself: node-boxes.spec.ts
import { expect, test, type Page } from "@playwright/test";
import {
  FILL,
  hearTexts,
  rectOf,
  written,
  type Rect,
  type Written,
} from "./boxes.ts";
import { drag, like, picture, settle, watch, type Rgb } from "./page.ts";

test.use({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  contextOptions: { reducedMotion: "reduce" },
});

interface InPage {
  graph: {
    zoomOut(): void;
    fitNodes(ids: readonly string[]): void;
    flyTo(id: string): void;
  };
}

const LINE: Rgb = [255, 0, 255];

async function open(page: Page, scene: string) {
  const watched = watch(page);
  await hearTexts(page);
  await page.goto(`/?case=met-${scene}`);
  const drawing = page.getByRole("img", { name: /^Boxes met: / });
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  await settle(page);
  const red = () => rectOf(drawing, FILL.red);
  return { drawing, red, ...watched };
}

const change = (page: Page) =>
  page.getByRole("button", { name: "Change", exact: true }).click();

const meets = ({ x, y, width, font }: Written, box: Rect) =>
  x < box.left + box.width &&
  x + width > box.left &&
  y - 0.8 * font < box.top + box.height &&
  y + 0.2 * font > box.top;

const named = async (page: Page, words: RegExp) =>
  (await written(page)).filter(({ text }) => words.test(text));

test("the strokes across a bent line stand before the box, not under it", async ({
  page,
}) => {
  const { drawing, red } = await open(page, "struck");
  await expect.poll(async () => (await red()).width).toBeGreaterThan(40);
  const { left, top, height } = await red();
  // Across the line, which is 1 px wide and comes from the left: the head of its arrow is no higher than 6 px
  const highest = async () => {
    const shown = await picture(drawing);
    const isLine = like(LINE);
    const heights = Array.from({ length: 40 }, (_, i) => {
      let found = 0;
      for (let y = top - 20; y < top + height + 30; y += 1)
        if (isLine(shown.at(left - 8 - i, y))) found += 1;
      return found;
    });
    return Math.max(...heights);
  };
  await expect.poll(highest).toBeGreaterThanOrEqual(4);
});

test("a box that gets wider has the name beside it give way", async ({
  page,
}) => {
  const { red } = await open(page, "widened");
  await expect.poll(async () => (await named(page, /^Skin$/)).length).toBe(1);
  const before = await red();
  await change(page);
  await expect
    .poll(async () => (await red()).width)
    .toBeGreaterThan(before.width + 40);
  const box = await red();
  // It is wide enough now to lie where the name was, and as high as before
  expect(box.height).toBe(before.height);
  await expect
    .poll(async () => (await named(page, /^Skin$/)).map((it) => meets(it, box)))
    .toEqual([false]);
});

test("the whole name of a selected box goes out of view with the box", async ({
  page,
}) => {
  await open(page, "left");
  const words = async () => (await named(page, /urinary|bladder/)).length;
  await expect.poll(words).toBeGreaterThan(0);
  await page.evaluate(() => (window as unknown as InPage).graph.flyTo("far"));
  await expect.poll(words).toBe(0);
});

test("in a graph with a box a selected dot shrinks with the distances, so that it overlaps nothing further out", async ({
  page,
}) => {
  const { drawing, red } = await open(page, "close");
  const shares = async () => {
    const blue = await rectOf(drawing, FILL.blue);
    return blue.width / (await red()).width;
  };
  await expect.poll(shares).toBeGreaterThan(0);
  const before = await shares();
  const wide = (await red()).width;
  await page.evaluate(() => (window as unknown as InPage).graph.zoomOut());
  await expect.poll(async () => (await red()).width).toBeLessThan(wide * 0.8);
  await settle(page);
  await expect
    .poll(async () => Math.abs((await shares()) / before - 1))
    .toBeLessThan(0.12);
});

test("a view that shows the whole graph has room for a box that is hidden, too", async ({
  page,
}) => {
  const { drawing, red } = await open(page, "hidden");
  await change(page);
  await expect.poll(async () => (await red()).width).toBeGreaterThan(40);
  await settle(page);
  const { width } = (await drawing.boundingBox())!;
  const box = await red();
  expect(box.left + box.width).toBeLessThan(width - 10);
});

test("the whole name of a cut box is shown to its end, however long it is", async ({
  page,
}) => {
  await open(page, "long");
  await expect.poll(async () => (await named(page, /LEFT/)).length).toBe(1);
});

test("the name of a line keeps off a box where it has room beside it", async ({
  page,
}) => {
  const { red } = await open(page, "line");
  await expect.poll(async () => (await named(page, /^is a$/)).length).toBe(1);
  const box = await red();
  await expect
    .poll(async () => (await named(page, /^is a$/)).map((it) => meets(it, box)))
    .toEqual([false]);
});

test("the keyboard brings all of a box into view, inside a ring with the box's own corners", async ({
  page,
}) => {
  const { drawing, red } = await open(page, "keys");
  await expect.poll(async () => (await red()).width).toBeGreaterThan(200);
  const whole = (await red()).width;
  const button = page.getByRole("application").getByRole("button");
  await button.focus();
  // The box is cut off at the left, its middle still in view
  const { left } = await red();
  await drag(
    page,
    drawing,
    { x: -(left + 80), y: 0 },
    { x: 700, y: 20 },
    async () => void (await settle(page)),
  );
  await expect.poll(async () => (await red()).width).toBeLessThan(whole - 20);
  await page.keyboard.press("ArrowLeft");
  await expect(button).toHaveAccessibleName(/^Ox/);
  await expect.poll(async () => (await red()).width).toBeGreaterThan(whole - 2);
  expect((await red()).left).toBeGreaterThan(5);
  // The ellipse of a round ring would cut through a box that is so wide
  const { width, height } = (await drawing
    .page()
    .locator(".skg-current")
    .boundingBox())!;
  expect(width).toBeGreaterThan(3 * height);
  await expect(button).toHaveCSS("border-top-left-radius", "8px");
});
