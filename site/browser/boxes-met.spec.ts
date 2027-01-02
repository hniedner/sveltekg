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
import {
  decode,
  drag,
  like,
  picture,
  settle,
  watch,
  type Rgb,
} from "./page.ts";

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
    relayout(): void;
    toPng(): Promise<Blob>;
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

test("the strokes across a wide line that comes to a low box from below are seen before the head of its arrow", async ({
  page,
}) => {
  const { drawing, red } = await open(page, "below");
  await expect.poll(async () => (await red()).width).toBeGreaterThan(40);
  const { left, top, width, height } = await red();
  const middle = Math.round(left + width / 2);
  // How far the line, its strokes and its head go across, for each pixel of the way down from the box
  const across = async () => {
    const shown = await picture(drawing);
    const isLine = like(LINE);
    const columns = Array.from({ length: 61 }, (_, i) => middle - 30 + i);
    return Array.from(
      { length: 120 },
      (_, i) =>
        columns.filter((x) => isLine(shown.at(x, top + height + i))).length,
    );
  };
  // The line is 10 px wide, the head has its widest end last, and the slanted strokes reach 9 px to each side
  const strokes = async () => {
    const all = await across();
    const base = all.lastIndexOf(Math.max(...all));
    return all.slice(base + 2).filter((wide) => wide >= 12).length;
  };
  await expect.poll(strokes).toBeGreaterThanOrEqual(4);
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
  // It lies where the name was, but not on the dot, and is as high as before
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

test("just outside the view nothing is left of a selected box, its whole name neither", async ({
  page,
}) => {
  const { drawing, red } = await open(page, "out");
  const words = async () => (await named(page, /urinary|bladder/)).length;
  await expect.poll(words).toBeGreaterThan(0);
  const view = (await drawing.boundingBox())!;
  const { top } = await red();
  // With the button held down all the time: a view that is let go glides on
  const to = async (y: number) => {
    await page.mouse.move(view.x + 60, view.y + 20 + y);
    await settle(page);
  };
  await to(0);
  await page.mouse.down();
  await to(1);
  await to(view.height - top - 20);
  expect((await red()).width).toBeGreaterThan(0);
  // In steps that are less than the height of the name, which stands over the box and would still be in view
  let y = view.height - top - 20;
  while ((await red()).width > 0 && y < view.height) await to((y += 4));
  // Past the last of its pixels, too pale to be found
  await to(y + 2);
  expect((await red()).width).toBe(0);
  await expect.poll(words).toBe(0);
  await page.mouse.up();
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

test("a name that is cut for its length alone is shown whole too", async ({
  page,
}) => {
  await open(page, "wide");
  await expect.poll(async () => (await named(page, /LEFT/)).length).toBe(1);
});

test("of a word that no line has room for the beginning is shown", async ({
  page,
}) => {
  const { drawing } = await open(page, "unbroken");
  const { width } = (await drawing.boundingBox())!;
  await expect
    .poll(async () =>
      (await named(page, /^START.{100}/)).map(({ x }) => x > 0 && x < width),
    )
    .toEqual([true]);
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

test("where boxes cannot be loaded for a graph that is shown, its picture goes, and the graph is back with the next try", async ({
  page,
}) => {
  const failed = page.getByText("The graph could not be drawn.");
  // The layout is the page's own: all that is fetched after the first picture is for boxes
  const { drawing, red } = await open(page, "late");
  let refused = 0;
  await page.route(/\.js$/, (route) => {
    refused += 1;
    return route.abort();
  });
  await change(page);
  await expect(failed).toBeVisible();
  expect(refused).toBeGreaterThan(0);
  await expect(drawing).toHaveCount(0);
  await expect(page.getByText("Of before")).toHaveCount(0);
  const saved = page.evaluate(() =>
    (window as unknown as InPage).graph.toPng().then(
      () => "a picture",
      (error: Error) => error.message,
    ),
  );
  expect(await saved).toMatch(/could not be loaded/);
  await page.unroute(/\.js$/);
  await page.evaluate(() => (window as unknown as InPage).graph.relayout());
  await expect(failed).toHaveCount(0);
  await expect.poll(async () => (await red()).width).toBeGreaterThan(40);
});

test("in ranks boxes keep clear of each other, also after the name of one has grown", async ({
  page,
}) => {
  const { drawing } = await open(page, "ranks");
  const rects = () =>
    Promise.all(
      (["red", "blue", "violet"] as const).map((name) =>
        rectOf(drawing, FILL[name]),
      ),
    );
  // From one to the next down the rank, at whichever scale all is seen
  const gaps = async () => {
    const all = await rects();
    return all.slice(1).map(({ top }, i) => top - all[i].top - all[i].height);
  };
  await expect.poll(async () => Math.min(...(await gaps()))).toBeGreaterThan(3);
  const before = (await rects())[1].height;
  await change(page);
  await settle(page);
  await expect
    .poll(async () => (await rects())[1].height)
    .toBeGreaterThan(before * 1.5);
  await expect.poll(async () => Math.min(...(await gaps()))).toBeGreaterThan(3);
});

test("lines of other looks that leave a box together are plain up to where they part, also in a picture, and the one that is pointed at has one look all the way", async ({
  page,
}) => {
  const { drawing, red, errors } = await open(page, "shared");
  await expect.poll(async () => (await red()).width).toBeGreaterThan(40);
  const box = await red();
  const [x, y] = [
    Math.round(box.left + box.width + 8),
    Math.round(box.top + box.height / 2),
  ];
  const isAt = async (colour: Rgb) =>
    like(colour)((await picture(drawing)).at(x, y));
  await expect.poll(() => isAt(FILL.green)).toBe(true);
  // Each has its own after that
  const shown = await picture(drawing);
  for (const name of ["blue", "teal", "violet"] as const)
    expect(shown.find(like(FILL[name])).count, name).toBeGreaterThan(50);
  const png = await page.evaluate(async () => {
    const blob = await (window as unknown as InPage).graph.toPng();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return btoa(Array.from(bytes, (one) => String.fromCharCode(one)).join(""));
  });
  const { data } = await decode(page, png);
  let green = 0;
  for (let i = 0; i < data.length; i += 4)
    if (like(FILL.green)([data[i], data[i + 1], data[i + 2]])) green += 1;
  expect(green).toBeGreaterThan(20);
  await change(page);
  await expect.poll(() => isAt(FILL.violet)).toBe(true);
  expect(errors).toEqual([]);
});

test("a line whose way is chosen leaves a box level at the middle of its facing side, comes to the next one so, and is clicked where it is drawn", async ({
  page,
}) => {
  const { drawing } = await open(page, "way");
  const boxes = async () => ({
    red: await rectOf(drawing, FILL.red),
    blue: await rectOf(drawing, FILL.blue),
  });
  await expect.poll(async () => (await boxes()).blue.width).toBeGreaterThan(30);
  const isLine = like(FILL.green);
  // Beside the facing sides, as high as their middles, and half way
  const seen = async (way: 1 | -1) => {
    const { red, blue } = await boxes();
    const shown = await picture(drawing);
    const [from, to] = [red, blue].map(({ left, top, width, height }, i) => ({
      x: left + width / 2 + way * (i === 0 ? 1 : -1) * (width / 2 + 12),
      y: top + height / 2,
    }));
    // The piece with the head of the arrow is a little longer than the other one, so it is a pixel or two off the middle
    const x = Math.round((from.x + to.x) / 2);
    const rows = [0, -1, 1, -2, 2, -3, 3, -4, 4].map(
      (off) => Math.round((from.y + to.y) / 2) + off,
    );
    const half = { x, y: rows.find((y) => isLine(shown.at(x, y))) ?? -1 };
    const at = [from, to, half].map(({ x, y }) =>
      isLine(shown.at(Math.round(x), Math.round(y))),
    );
    // A straight one would be there
    const quarter = {
      x: from.x + (to.x - from.x) / 6,
      y: from.y + (to.y - from.y) / 6,
    };
    const isStraight = isLine(
      shown.at(Math.round(quarter.x), Math.round(quarter.y)),
    );
    return { at, isStraight, half };
  };
  await expect.poll(async () => (await seen(1)).at).toEqual([true, true, true]);
  const { isStraight, half } = await seen(1);
  expect(isStraight).toBe(false);
  await drawing.click({ position: half });
  await expect(page).toHaveTitle("Clicked e");
  // Dragged to the other side of the first, and the mouse away: a line has another colour under that
  const { red, blue } = await boxes();
  const middle = blue.left + blue.width / 2;
  const y = blue.top + blue.height / 2;
  const by = { x: red.left - 150 - middle, y: 20 };
  await drag(page, drawing, by, { x: middle, y });
  await page.mouse.move(2, 2);
  await expect
    .poll(async () => (await seen(-1)).at)
    .toEqual([true, true, true]);
});

test("a line from a node to itself is a loop, and is clicked as one, also where the way of lines is chosen", async ({
  page,
}) => {
  const { drawing } = await open(page, "loop");
  const loop = async () => (await picture(drawing)).find(like(FILL.green));
  await expect.poll(async () => (await loop()).count).toBeGreaterThan(100);
  const chosen = await loop();
  // Its tip is up and to the right: on the loop, in the row of the pixel that is furthest to the right
  const { at } = await picture(drawing);
  const x = chosen.left + chosen.width - 2;
  const rows = Array.from({ length: chosen.height }, (_, i) => chosen.top + i);
  const y = rows.find((row) => like(FILL.green)(at(x, row)))!;
  await drawing.click({ position: { x, y } });
  await expect(page).toHaveTitle("Clicked e");
  await change(page);
  await page.mouse.move(2, 2);
  await settle(page);
  await expect.poll(loop).toEqual(chosen);
});
