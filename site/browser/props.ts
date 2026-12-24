// The pages of the made-up graphs (src/Props.svelte): the names as the drawing writes them, read from the calls that
// write them in the page's own fonts, and the nodes as they are seen, read from the pixels.
import { expect, type Page } from "@playwright/test";
import { atRest, pixels, settle, watch } from "./page.ts";

/** The ink of a name: the box around its lines, in the drawing's pixels */
export interface Name {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export type Box = Omit<Name, "text">;

// Run in the page before it opens: notes each line written on the canvas of the names since it was last cleared
function recordNames() {
  const { prototype } = CanvasRenderingContext2D;
  const lines = new Map<string, number[] & { text?: string }>();
  const original = (name: "fillText" | "clearRect") =>
    Reflect.get(prototype, name) as (...all: unknown[]) => void;
  const [write, clear] = [original("fillText"), original("clearRect")];
  const isNames = (context: CanvasRenderingContext2D) =>
    context.canvas.classList.contains("skg-labels");
  prototype.clearRect = function (this: CanvasRenderingContext2D, ...all) {
    if (isNames(this)) lines.clear();
    clear.apply(this, all);
  };
  prototype.fillText = function (
    this: CanvasRenderingContext2D,
    ...all: [string, number, number]
  ) {
    write.apply(this, all);
    if (!isNames(this)) return;
    const [text, x, y] = all;
    const size = this.measureText(text);
    const to = this.getTransform();
    const ratio = window.devicePixelRatio;
    const from = to.transformPoint({
      x,
      y: y - size.actualBoundingBoxAscent,
    });
    const end = to.transformPoint({
      x: x + size.width,
      y: y + size.actualBoundingBoxDescent,
    });
    // The lines of one name are written about one middle
    const key = `${to.e} ${to.f}`;
    const before = lines.get(key);
    const box = [from.x, from.y, end.x, end.y].map((side) => side / ratio);
    const now: number[] & { text?: string } = before
      ? [
          Math.min(before[0], box[0]),
          Math.min(before[1], box[1]),
          Math.max(before[2], box[2]),
          Math.max(before[3], box[3]),
        ]
      : box;
    const bare = text.replace(/[\u2068\u2069]/g, "");
    now.text = before ? `${before.text} ${bare}` : bare;
    lines.set(key, now);
  };
  Object.assign(window, {
    writtenNames: () =>
      [...lines.values()].map((box) => ({
        text: box.text,
        x: box[0],
        y: box[1],
        width: box[2] - box[0],
        height: box[3] - box[1],
      })),
  });
}

export const namesOf = (page: Page): Promise<Name[]> =>
  page.evaluate(() =>
    (window as unknown as { writtenNames(): Name[] }).writtenNames(),
  );

export const drawingOf = (page: Page) =>
  page.getByRole("img", { name: /^Made up: / });

/** Opens a page of a made-up graph without motion, and waits until its names are written and stay */
export async function openProps(page: Page, query: string) {
  const { errors, violations } = watch(page);
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(recordNames);
  await page.goto(`/?case=props&${query}`);
  await expect(drawingOf(page).locator("canvas").first()).toBeAttached();
  await expect
    .poll(async () => (await namesOf(page)).length)
    .toBeGreaterThan(0);
  await settle(page);
  await expect.poll(violations).toEqual([]);
  return errors;
}

export const namesAtRest = (page: Page) => atRest(page, () => namesOf(page));

/** Where the pixels of the nodes are, without the names over them; a test of each name's box */
export async function dotsUnder(page: Page, names: readonly Name[]) {
  const layer = drawingOf(page).locator("canvas.skg-labels");
  await layer.evaluate((canvas) => canvas.classList.add("props-unseen"));
  await settle(page);
  const shown = await pixels(drawingOf(page));
  await layer.evaluate((canvas) => canvas.classList.remove("props-unseen"));
  const isDot = (i: number) =>
    shown.data[i] < 60 && shown.data[i + 1] < 60 && shown.data[i + 2] > 200;
  return names.filter(({ x, y, width, height }) => {
    for (let row = Math.ceil(y); row < Math.floor(y + height); row += 1)
      for (let at = Math.ceil(x); at < Math.floor(x + width); at += 1) {
        const inside =
          row >= 0 && row < shown.height && at >= 0 && at < shown.width;
        if (inside && isDot((row * shown.width + at) * 4)) return true;
      }
    return false;
  });
}

export const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width - 0.5 &&
  b.x < a.x + a.width - 0.5 &&
  a.y < b.y + b.height - 0.5 &&
  b.y < a.y + a.height - 0.5;

/** The pairs of names that lie on each other */
export const onEachOther = (names: readonly Name[]) =>
  names.flatMap((one, i) =>
    names
      .slice(i + 1)
      .filter((other) => overlap(one, other))
      .map((other) => `${one.text} + ${other.text}`),
  );
