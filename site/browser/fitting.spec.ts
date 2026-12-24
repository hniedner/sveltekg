// The view that has some of the nodes in it, as the browser draws it. The cases without one: src/lib/fit-some.test.ts and
// drawn-methods.test.ts
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  drag,
  picture,
  spots as spotsOf,
  watch,
  type Rgb,
  type Spot,
} from "./page.ts";

const COLOURS = {
  a: [208, 0, 0],
  b: [0, 0, 208],
  c: [0, 160, 0],
  d: [208, 0, 208],
  e: [0, 160, 160],
  f: [128, 96, 64],
} satisfies Record<string, Rgb>;
type Id = keyof typeof COLOURS;
const ALL = Object.keys(COLOURS) as Id[];

const spots = (drawing: Locator) => spotsOf(drawing, COLOURS, ALL);
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

async function open(page: Page) {
  const { errors } = watch(page);
  await page.goto("/?case=point");
  const drawing = page.getByRole("img", { name: /^Pointing: / });
  await expect.poll(async () => Object.keys(await spots(drawing))).toEqual(ALL);
  const home = (await spots(drawing)) as Record<Id, Spot>;
  return { drawing, errors, home };
}

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

// The labels of this page are #ff6600. Whether some of one is at the edge of the drawing, where it would be cut
async function isCut(drawing: Locator): Promise<boolean> {
  const { width, height, find } = await picture(drawing);
  const all = find(([r, g, b]) => r > 200 && g - b > 40);
  expect(all.count).toBeGreaterThan(0);
  return (
    all.left < 6 ||
    all.top < 6 ||
    all.left + all.width > width - 6 ||
    all.top + all.height > height - 6
  );
}

// How far the middles of these nodes are inside the drawing at least; none that is out of it has one
async function inside(drawing: Locator, ids: Id[]): Promise<number> {
  const now = await spots(drawing);
  const { width, height } = (await drawing.boundingBox())!;
  return Math.min(
    ...ids.map((id) => {
      const at = now[id];
      return at ? Math.min(at.x, at.y, width - at.x, height - at.y) : -Infinity;
    }),
  );
}

test("nodes that are shown and fitted in one task are in view with their names, closer than the whole graph", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page);
  await press(page, "Show b and c alone, and fit them");
  await expect(drawing).toHaveAccessibleName(/2 nodes/);
  const now = await atRest(page, () => spots(drawing));
  expect(Object.keys(now)).toEqual(["b", "c"]);
  expect(await inside(drawing, ["b", "c"])).toBeGreaterThan(20);
  expect(apart(now.b!, now.c!)).toBeGreaterThan(1.2 * apart(home.b, home.c));
  expect(await isCut(drawing)).toBe(false);
  expect(errors).toEqual([]);
});

test("all nodes are the picture of the whole graph", async ({ page }) => {
  const { drawing, errors, home } = await open(page);
  await press(page, "Fit a and b");
  await expect
    .poll(async () => apart((await spots(drawing)).a!, home.a))
    .toBeGreaterThan(10);
  await press(page, "Fit all");
  await expect
    .poll(async () => {
      const now = await spots(drawing);
      return ALL.every((id) => now[id] && apart(now[id], home[id]) < 2);
    })
    .toBe(true);
  expect(errors).toEqual([]);
});

test("nodes that a layout moves are in view at its end", async ({ page }) => {
  const { drawing, errors, home } = await open(page);
  await press(page, "Settle, and fit a and b");
  const now = await atRest(page, () => spots(drawing));
  expect(await inside(drawing, ["a", "b"])).toBeGreaterThan(20);
  expect(apart(now.a!, home.a)).toBeGreaterThan(5);
  expect(await isCut(drawing)).toBe(false);
  expect(errors).toEqual([]);
});

for (const [when, by, isFitted] of [
  ["the nodes are fitted again", 0, true],
  ["they are not once the user has moved the view", 150, false],
] as const)
  test(`in a narrower drawing ${when}`, async ({ page }) => {
    const { drawing, errors } = await open(page);
    await press(page, "Fit a and b");
    await atRest(page, () => spots(drawing));
    if (by) await drag(page, drawing, { x: 0, y: by });
    await press(page, "Narrow");
    await expect
      .poll(async () => (await drawing.boundingBox())!.width)
      .toBeLessThan(330);
    // How far they are under the middle, where they are once they are fitted
    const under = async () => {
      const { a, b } = await spots(drawing);
      const { height } = (await drawing.boundingBox())!;
      return a && b ? (a.y + b.y - height) / 2 : Infinity;
    };
    const inView = () => inside(drawing, ["a", "b"]);
    if (isFitted) await expect.poll(inView).toBeGreaterThan(20);
    const rested = await atRest(page, under);
    expect(Math.abs(rested) < 20).toBe(isFitted);
    expect(errors).toEqual([]);
  });
