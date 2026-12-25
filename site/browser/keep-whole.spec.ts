// A view that shows the whole graph goes on showing it when the data change, as it is drawn. The page: src/Keep.svelte
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  drag,
  pixels,
  settle,
  spots,
  watch,
  type Pixels,
  type Rgb,
} from "./page.ts";
import { finger } from "./touch.ts";

// The node that opens, and its eleven children
const CHILDREN = {
  c1: [208, 0, 0],
  c2: [0, 160, 0],
  c3: [208, 0, 208],
  c4: [0, 160, 160],
  c5: [128, 96, 64],
  c6: [255, 128, 0],
  c7: [128, 0, 255],
  c8: [0, 96, 0],
  c9: [255, 0, 128],
  c10: [160, 160, 0],
  c11: [128, 0, 0],
} satisfies Record<string, Rgb>;
const ORGAN = { organ: [0, 0, 208] as Rgb };
type Child = keyof typeof CHILDREN;
const ALL = Object.keys(CHILDREN) as Child[];

// The first picture alone can take five seconds on a loaded machine
const SLOW = { timeout: 15_000 };

const drawingOf = (page: Page) => page.getByRole("img", { name: /^Keeping: / });
const nodes = (drawing: Locator, count: number) =>
  expect(drawing).toHaveAccessibleName(
    new RegExp(`^Keeping: ${count} nodes`),
    SLOW,
  );
const whole = (page: Page) =>
  page.getByRole("button", { name: "Show the whole graph" }).click();

// The picture once it has come to rest
async function rested(page: Page) {
  const drawing = drawingOf(page);
  await expect(drawing).not.toHaveAttribute("aria-busy", "true", SLOW);
  return atRest(page, () => pixels(drawing));
}

const organOf = async (drawing: Locator) =>
  (await spots(drawing, ORGAN, ["organ"])).organ;

async function visit(page: Page, query: string, count: number) {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = drawingOf(page);
  await nodes(drawing, count);
  await rested(page);
  return { drawing, errors };
}

// The pixels on which something is drawn: not the surface's, as one near the corner is
function ink({ width, height, data }: Pixels): boolean[] {
  const surface = 4 * (10 * width + 10);
  return Array.from({ length: width * height }, (_, i) =>
    [0, 1, 2].some((c) => Math.abs(data[4 * i + c] - data[surface + c]) > 24),
  );
}

// The share of what either has drawn that the other has not: 0 where the two pictures show the same
function apart(one: Pixels, other: Pixels): number {
  const theirs = ink(other);
  let [either, only] = [0, 0];
  ink(one).forEach((mine, i) => {
    either += Number(mine || theirs[i]);
    only += Number(mine !== theirs[i]);
  });
  return only / either;
}

// A press on the node opens it, as a user would
async function open(page: Page, drawing: Locator) {
  await expect.poll(() => organOf(drawing), SLOW).toBeDefined();
  await drawing.click({ position: (await organOf(drawing))! });
  await nodes(drawing, 16);
}

const STORIES = [
  ["a node that is opened", "keep-open", 5, 16, open],
  [
    "a part of a large graph in place of all of it",
    "keep-few",
    400,
    21,
    async (page: Page) => {
      await page.getByRole("button", { name: "Show a part" }).click();
      await nodes(drawingOf(page), 21);
    },
  ],
] as const;

test("a node that is opened has all its children in view", async ({ page }) => {
  const { drawing, errors } = await visit(page, "keep-open", 5);
  await open(page, drawing);
  // They glide from the opened node, where all of them are in view: only where they come to rest says anything
  await rested(page);
  await expect
    .poll(async () => Object.keys(await spots(drawing, CHILDREN, ALL)))
    .toEqual(ALL);
  expect(errors).toEqual([]);
});

// Names and all: the picture is the one that the button for the whole graph gives
for (const [what, query, before, after, change] of STORIES)
  test(`${what} is shown whole, with its names`, async ({ page, context }) => {
    const other = await context.newPage();
    const asked = await visit(other, query, before);
    await change(other, asked.drawing);
    await nodes(asked.drawing, after);
    await rested(other);
    await whole(other);
    await settle(other);
    // Off the drawing: what is under the pointer looks hovered
    await other.mouse.move(0, 0);
    const wanted = await rested(other);
    await other.close();

    const { drawing, errors } = await visit(page, query, before);
    await change(page, drawing);
    await page.mouse.move(0, 0);
    await expect
      .poll(async () => apart(await pixels(drawing), wanted), SLOW)
      .toBeLessThan(0.1);
    expect(errors).toEqual([]);
  });

const part = async (page: Page) => {
  await page.getByRole("button", { name: "Show a part" }).click();
  await nodes(drawingOf(page), 21);
};
const beside = { x: 30, y: 30 };

// The library itself tells of neither that it is over
const GESTURES = [
  [
    "a secondary click and the way to a menu's item",
    async (page: Page, drawing: Locator) => {
      await drawing.click({ button: "right", position: beside });
      const { x, y } = (await drawing.boundingBox())!;
      await page.mouse.move(x + 130, y + 90, { steps: 4 });
    },
  ],
  [
    "two fingers that are lifted one after the other, and the button for the whole graph",
    async (page: Page, drawing: Locator) => {
      const [one, other] = [
        { x: 200, y: 150 },
        { x: 300, y: 150 },
      ];
      await finger(drawing, "start", [one]);
      await finger(drawing, "start", [one, other]);
      await finger(drawing, "move", [one, { x: 340, y: 150 }]);
      await finger(drawing, "end", [one], other);
      await finger(drawing, "end", [], one);
      await whole(page);
    },
  ],
] as const;

for (const [what, gesture] of GESTURES)
  test(`after ${what} the view still goes on showing the whole graph`, async ({
    page,
  }) => {
    const { drawing, errors } = await visit(page, "keep-few", 400);
    await gesture(page, drawing);
    await rested(page);
    await part(page);
    await page.mouse.move(0, 0);
    const shown = await rested(page);
    await whole(page);
    await page.mouse.move(0, 0);
    expect(apart(shown, await rested(page))).toBeLessThan(0.1);
    expect(errors).toEqual([]);
  });

test("where the user has taken the view, opening a node leaves it", async ({
  page,
}) => {
  const { drawing, errors } = await visit(page, "keep-open", 5);
  await drag(page, drawing, { x: 120, y: 60 });
  await rested(page);
  await expect.poll(() => organOf(drawing)).toBeDefined();
  const before = (await organOf(drawing))!;
  await open(page, drawing);
  await rested(page);
  // The node that was opened is where it was: neither has the view moved nor has the graph been drawn smaller
  await expect
    .poll(async () => {
      const now = await organOf(drawing);
      return now ? Math.hypot(now.x - before.x, now.y - before.y) : Infinity;
    })
    .toBeLessThan(3);
  expect(errors).toEqual([]);
});
