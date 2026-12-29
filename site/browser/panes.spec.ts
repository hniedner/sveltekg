// A graph in a pane whose size the user sets, and which the application hides for a while
import { expect, test, type Locator, type Page } from "@playwright/test";
import { wheel } from "./gestures.ts";
import {
  atRest,
  decode,
  hold,
  pixels,
  picture,
  release,
  settle,
  slowClockAndFrames,
  unlike,
  watch,
  withoutWebGL2,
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

// By so many pixels, in twenty steps, each of which is shown
async function dragDivider(page: Page, by: number) {
  const { x, y, width, height } = (await divider(page).boundingBox())!;
  const [across, down] = [x + width / 2, y + height / 2];
  await page.mouse.move(across, down);
  await page.mouse.down();
  for (let step = 1; step <= 20; step += 1) {
    await page.mouse.move(across, down + (step / 20) * by);
    await settle(page);
  }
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
  expect(shots.length).toBe(20);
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
  for (let step = 0; step < 12; step += 1) {
    await page.keyboard.press("ArrowUp");
    await settle(page);
  }
  await still(page);
  const { shots } = await taken();
  expect(shots.length).toBe(12);
  expect(sizesOf(shots.filter(isWrong))).toEqual([]);
  expect(sizesOf(shots.filter(isCut))).toEqual([]);
  // Another direction would turn it on its side
  const kept = (await lie(page)).form / before.form;
  expect(kept).toBeGreaterThan(0.8);
  expect(kept).toBeLessThan(1.25);
  await page.getByRole("button", { name: "Lay out anew" }).click();
  await still(page);
  // Another arrangement by the same measure; how much wider is a matter of the font
  expect((await lie(page)).form / before.form).toBeGreaterThan(1.25);
  expect(errors).toEqual([]);
});

test("laid out anew in the same step in which its pane gets another shape, the graph is laid out for that", async ({
  page,
}) => {
  const { drawing, errors } = await visit(page, "pane-cqh");
  // As it is to look: low first, and laid out anew when that is at rest
  await divider(page).focus();
  await page.keyboard.press("Home");
  await still(page);
  const kept = await pixels(drawing);
  await page.getByRole("button", { name: "Lay out anew" }).click();
  await still(page);
  const wanted = await pixels(drawing);
  expect(unlike(kept, wanted)).toBeGreaterThan(0.5);
  await visit(page, "pane-cqh");
  await page
    .getByRole("button", { name: "Low, and laid out for that" })
    .click();
  await expect
    .poll(async () => unlike(await pixels(drawing), wanted))
    .toBeLessThan(0.01);
  expect(errors).toEqual([]);
});

test("a view that the user has moved shows its nodes and lines as before when the divider is back, and stays where it is meanwhile", async ({
  page,
}) => {
  const { drawing, errors } = await visit(page, "pane-cqh");
  // Without the names: one that finds room in the other size may stay
  await page
    .locator("canvas.skg-labels")
    .evaluate((names: HTMLElement) =>
      names.style.setProperty("visibility", "hidden"),
    );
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

const text = (page: Page) => page.getByText(/^Graph as text: /);
const boxOf = async (of: Locator) => {
  const { x, y, width, height } = (await of.boundingBox())!;
  return { left: x, top: y, right: x + width, bottom: y + height, height };
};
const region = (page: Page) => page.getByRole("region", { name: "Graph" });
const group = (page: Page) => page.getByRole("group", { name: "Panes" });
// Of the text, not of the application's list below the pane
const lastEntry = (page: Page) =>
  group(page)
    .getByRole("listitem")
    .filter({ hasText: /^Concept 39/ });

for (const [how, query] of [
  ["a pane with a height", "pane-share"],
  ["a flex row", "pane-share-row"],
  ["a flex column, below the application's own line", "pane-share-column-bar"],
  ["a grid, below the application's own line", "pane-share-grid-bar"],
])
  test(`a height of 100 % fills ${how}, with the line of the text in it, and the open text scrolls there`, async ({
    page,
  }) => {
    const { drawing, errors } = await visit(page, query);
    for (const steps of [0, 8]) {
      await divider(page).focus();
      for (let i = 0; i < steps; i += 1) await page.keyboard.press("ArrowUp");
      const pane = await boxOf(region(page));
      const closed = await boxOf(group(page));
      expect(closed.bottom).toBeCloseTo(pane.bottom, 0);
      expect((await boxOf(text(page))).bottom).toBeLessThan(pane.bottom);
      const { height } = await boxOf(drawing);
      // All but the lines beside it
      expect(height).toBeGreaterThan(pane.height - 100);
      await text(page).click();
      const last = lastEntry(page);
      await last.scrollIntoViewIfNeeded();
      expect(await boxOf(group(page))).toEqual(closed);
      const entry = await boxOf(last);
      expect(entry.bottom).toBeLessThanOrEqual(pane.bottom);
      const open = await boxOf(drawing);
      expect(entry.top).toBeGreaterThan(open.bottom);
      expect(open.height).toBeGreaterThan(height / 3);
      await text(page).scrollIntoViewIfNeeded();
      await text(page).click();
      expect((await boxOf(drawing)).height).toBeCloseTo(height, 0);
    }
    expect(errors).toEqual([]);
  });

for (const [how, query] of [
  ["a pane with a height", "pane-share-below"],
  [
    "a flex column, below the application's own line",
    "pane-share-column-bar-below",
  ],
])
  test(`a height of 100 % fills ${how}, with the buttons below the drawing and the line of the text in it`, async ({
    page,
  }) => {
    const { drawing, errors } = await visit(page, query);
    const buttons = page.getByRole("group", { name: "View" });
    for (const steps of [0, 8]) {
      await divider(page).focus();
      for (let i = 0; i < steps; i += 1) await page.keyboard.press("ArrowUp");
      // From the top: under the drawing, above the text, within the pane, which the component fills
      await expect
        .poll(async () => {
          const pane = await boxOf(region(page));
          const [over, under, line] = [
            await boxOf(drawing),
            await boxOf(buttons),
            await boxOf(text(page)),
          ];
          return {
            underTheDrawing: under.top >= over.bottom,
            aboveTheText: under.bottom <= line.top,
            textInThePane: line.bottom <= pane.bottom,
            fills:
              Math.abs((await boxOf(group(page))).bottom - pane.bottom) < 1,
            // All but the lines beside it
            drawingIsHigh: over.height > pane.height - 130,
          };
        })
        .toEqual({
          underTheDrawing: true,
          aboveTheText: true,
          textInThePane: true,
          fills: true,
          drawingIsHigh: true,
        });
    }
    expect(errors).toEqual([]);
  });

test("in a pane that is filled the notice that the graph is being arranged takes no room from the drawing", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(slowClockAndFrames);
  const { drawing } = await visit(page, "pane-share-force-controls");
  const before = await boxOf(drawing);
  await hold(page);
  await page.getByRole("button", { name: "Lay out anew" }).click();
  const notice = page.getByText("The graph is being arranged.");
  await expect(notice).toBeVisible();
  expect(await boxOf(drawing)).toEqual(before);
  // It is read on the ground of the parts, over the drawing
  const { top, bottom } = await boxOf(notice);
  expect(top).toBeGreaterThanOrEqual(before.top);
  expect(bottom).toBeLessThan(before.bottom);
  // Nor from the buttons, also where one reads from right to left
  await page.evaluate(() => (document.documentElement.dir = "rtl"));
  const buttons = await boxOf(page.getByRole("group", { name: "View" }));
  expect((await boxOf(notice)).right).toBeLessThanOrEqual(buttons.left);
  await release(page);
  await expect(notice).toHaveCount(0, { timeout: 60_000 });
});

test("a height of 50 % is half of the pane, with the line of the text", async ({
  page,
}) => {
  await visit(page, "pane-half");
  const pane = await boxOf(region(page));
  const { top, height } = await boxOf(group(page));
  expect(top).toBeCloseTo(pane.top, 0);
  expect(height).toBeCloseTo(pane.height / 2, 0);
  expect((await boxOf(text(page))).bottom).toBeLessThan(top + height);
});

// As without a height: 24rem
for (const [why, query] of [
  ["of an element that has no height", "pane-share-none"],
  ["with a length taken off", "pane-mixed"],
])
  test(`a share ${why} leaves the drawing the height it has by itself, not none`, async ({
    page,
  }) => {
    const { drawing } = await visit(page, query);
    expect((await boxOf(drawing)).height).toBe(384);
  });

test("without WebGL2 the text fills a pane that is to be filled, and scrolls in it", async ({
  page,
}) => {
  await withoutWebGL2(page);
  await page.goto("/?case=pane-share");
  await expect(text(page)).toBeVisible();
  const last = lastEntry(page);
  await last.scrollIntoViewIfNeeded();
  const pane = await boxOf(region(page));
  expect((await boxOf(group(page))).bottom).toBeCloseTo(pane.bottom, 0);
  expect((await boxOf(last)).bottom).toBeLessThanOrEqual(pane.bottom);
});

for (const [query, height] of [
  ["pane-length", 200],
  ["pane-length-row", 200],
  ["pane-length-column-bar", 200],
  ["pane-length-grid-bar", 200],
  ["pane-plain", 384],
  // Higher than what is left of the pane
  ["pane-plain-row", 384],
  ["pane-plain-column-bar", 384],
] as const)
  test(`${query}: a drawing whose height is a length, or not set, has it in any pane, with the text as long as it is below it`, async ({
    page,
  }) => {
    const { drawing } = await visit(page, query);
    const below = async () => {
      const [{ bottom, height }, line] = [
        await boxOf(drawing),
        await boxOf(page.locator("details")),
      ];
      return { height, gap: line.top - bottom, line: line.height };
    };
    const closed = await below();
    // Firefox tells of boxes in single precision: 384.00003 where one begins between two pixels
    expect(closed.height).toBeCloseTo(height, 3);
    expect(closed.gap).toBeCloseTo(0, 0);
    expect(closed.line).toBeGreaterThan(25);
    await text(page).click();
    await expect(lastEntry(page)).toBeVisible();
    const open = await below();
    expect(open).toMatchObject({ height: closed.height, gap: closed.gap });
    // Forty entries, none of them scrolled out of sight
    expect(open.line).toBeGreaterThan(40 * 16);
  });
