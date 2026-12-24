// A graph in a pane whose size the user sets, and which the application hides for a while
import { expect, test, type Page } from "@playwright/test";
import { wheel } from "./gestures.ts";
import {
  atRest,
  decode,
  pixels,
  picture,
  settle,
  slowClockAndFrames,
  unlike,
  watch,
} from "./page.ts";
import { lookAtSizes, type Shot } from "./panes.ts";

// The first picture alone can take five seconds on a loaded machine
const SLOW = { timeout: 15_000 };

const drawingOf = (page: Page) => page.getByRole("img", { name: /^Panes: / });
const divider = (page: Page) =>
  page.getByRole("slider", { name: "Height of the graph" });
const still = (page: Page) =>
  atRest(page, async () =>
    (await drawingOf(page).screenshot()).toString("base64"),
  );

async function visit(page: Page, query: string) {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  await expect(page.locator("canvas").first()).toBeAttached(SLOW);
  await expect
    .poll(async () => {
      const { data } = await pixels(drawingOf(page));
      return data.some((value) => value < 100);
    }, SLOW)
    .toBe(true);
  await still(page);
  return { drawing: drawingOf(page), errors };
}

// By so many pixels, in sixty steps
async function dragDivider(page: Page, by: number) {
  const { x, y, width, height } = (await divider(page).boundingBox())!;
  const [across, down] = [x + width / 2, y + height / 2];
  await page.mouse.move(across, down);
  await page.mouse.down();
  await page.mouse.move(across, down + by, { steps: 60 });
  await page.mouse.up();
}

// Without the graph, without names, or of another size than the view
const isWrong = ({ isSharp, nodes, names }: Shot) =>
  !isSharp || nodes.count === 0 || names.count === 0;
const isCut = ({ width, height, nodes }: Shot) =>
  nodes.left === 0 ||
  nodes.top === 0 ||
  nodes.right === width - 1 ||
  nodes.bottom === height - 1;
const sizesOf = (shots: readonly Shot[]) =>
  shots.map(({ width, height }) => `${width} x ${height}`);

test("a divider is dragged: at each size the graph and its names are drawn for that size, once, and the whole is in view", async ({
  page,
}) => {
  const { errors } = await visit(page, "pane-cqh");
  const taken = await lookAtSizes(page);
  await dragDivider(page, -220);
  await still(page);
  const { shots, written } = await taken();
  expect(shots.length).toBeGreaterThan(10);
  expect(sizesOf(shots.filter(isWrong))).toEqual([]);
  expect(sizesOf(shots.filter(isCut))).toEqual([]);
  // At rest it is drawn once more, with room for the names
  expect(written).toBeLessThan(1.5 * shots.length);
  expect(errors).toEqual([]);
});

// The nodes' box: how wide it is for its height, and where its middle is in the view
async function lie(page: Page) {
  const shown = await picture(drawingOf(page));
  const nodes = shown.find(([r, g, b]) => r < 60 && g < 60 && b > 180);
  return {
    form: nodes.width / nodes.height,
    x: nodes.left + nodes.width / 2 - shown.width / 2,
    y: nodes.top + nodes.height / 2 - shown.height / 2,
  };
}

test("a pane that is made low by the keyboard keeps the arrangement of its graph, whole in view, until that is laid out anew", async ({
  page,
}) => {
  const { errors } = await visit(page, "pane-cqh");
  const before = await lie(page);
  const taken = await lookAtSizes(page);
  await divider(page).focus();
  for (let step = 0; step < 12; step += 1) await page.keyboard.press("ArrowUp");
  await still(page);
  const { shots } = await taken();
  expect(shots.length).toBeGreaterThan(2);
  expect(sizesOf(shots.filter(isWrong))).toEqual([]);
  expect(sizesOf(shots.filter(isCut))).toEqual([]);
  // Another direction would turn it on its side
  const kept = (await lie(page)).form / before.form;
  expect(kept).toBeGreaterThan(0.8);
  expect(kept).toBeLessThan(1.25);
  await page.getByRole("button", { name: "Lay out anew" }).click();
  await still(page);
  expect((await lie(page)).form / before.form).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test("laid out anew in the same step in which its pane gets another shape, the graph is laid out for that", async ({
  page,
}) => {
  const { errors } = await visit(page, "pane-cqh");
  const before = await lie(page);
  await page
    .getByRole("button", { name: "Low, and laid out for that" })
    .click();
  await still(page);
  expect((await lie(page)).form / before.form).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test("a view that the user has moved shows the same when the divider is back, and stays where it is meanwhile", async ({
  page,
}) => {
  const { drawing, errors } = await visit(page, "pane-cqh");
  const whole = await pixels(drawing);
  await wheel(page, drawing);
  await still(page);
  const [mine, before] = [await lie(page), await pixels(drawing)];
  // It is a view of the user's own
  expect(unlike(before, whole)).toBeGreaterThan(0.5);
  await dragDivider(page, -100);
  await still(page);
  const low = await lie(page);
  // Not fitted into the view anew: as far from the middle as before for its size
  expect(Math.abs(low.x - mine.x)).toBeLessThan(20);
  expect(low.form / mine.form).toBeGreaterThan(0.9);
  await dragDivider(page, 100);
  await still(page);
  expect(unlike(await pixels(drawing), before)).toBeLessThan(0.05);
  expect(errors).toEqual([]);
});

test("a graph that was hidden looks from the first frame on as it did before", async ({
  page,
}) => {
  const { drawing, errors } = await visit(page, "pane-cqh");
  const before = await pixels(drawing, "device");
  const taken = await lookAtSizes(page);
  await page.getByRole("button", { name: "Hide the graph" }).click();
  await expect(drawing).toBeHidden();
  // Longer than a size takes to be at rest
  await page.evaluate(() => new Promise((done) => setTimeout(done, 300)));
  await page.getByRole("button", { name: "Show the graph" }).click();
  await still(page);
  const { shots } = await taken();
  expect(shots.length).toBeGreaterThan(0);
  expect(unlike(await decode(page, shots[0].png), before)).toBeLessThan(0.1);
  expect(unlike(await pixels(drawing, "device"), before)).toBeLessThan(0.01);
  expect(errors).toEqual([]);
});

test("a layout that has just begun draws nothing while its graph is hidden, and goes on to its end when it is shown", async ({
  page,
}) => {
  test.slow();
  const { errors } = watch(page);
  // So slow that it is on its way for long
  await page.addInitScript(slowClockAndFrames);
  await page.goto("/?case=pane-cqh-force");
  const drawing = drawingOf(page);
  await expect(page.locator("canvas").first()).toBeAttached(SLOW);
  await expect(drawing).toHaveAttribute("aria-busy", "true");
  const taken = await lookAtSizes(page);
  await page.getByRole("button", { name: "Hide the graph" }).click();
  await expect(drawing).toBeHidden();
  // What was under way when it was hidden
  await settle(page);
  await taken();
  await page.evaluate(() => new Promise((done) => setTimeout(done, 1000)));
  expect((await taken()).written).toBe(0);
  await expect(page.locator(".skg-drawing")).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await page.getByRole("button", { name: "Show the graph" }).click();
  await expect(drawing).toHaveAttribute("aria-busy", "false", {
    timeout: 60_000,
  });
  expect((await taken()).written).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});
