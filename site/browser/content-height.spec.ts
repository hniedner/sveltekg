// A drawing that is as high as its graph of boxes needs, up to a limit, and the view of one that needs more
// (site/src/Content.svelte).
import { expect, test, type Page } from "@playwright/test";
import { FILL, hearTexts, rectOf, textsIn, written } from "./boxes.ts";
import { atRest, settle, watch } from "./page.ts";

test.use({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  contextOptions: { reducedMotion: "reduce" },
});

interface InPage {
  heights: number[];
  asked: number;
  told: { width: number; height: number };
  graph: Record<"fit" | "zoomIn" | "relayout", () => void> & {
    toPng(options: object): Promise<Blob>;
  };
}
// Of a graph whose drawing has the default height, 24rem
const USUAL = 384;
// 80 % of the window
const MOST = 640;
// What is free above and below a whole graph
const FREE = 30;

async function open(page: Page, scene: string) {
  const watched = watch(page);
  await hearTexts(page);
  await page.goto(`/?case=content-${scene}`);
  const drawing = page.getByRole("img", {
    name: /^Content: /,
    includeHidden: true,
  });
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  await settle(page);
  const at = (name: "red" | "blue") => rectOf(drawing, FILL[name]);
  const high = async () => (await drawing.boundingBox())?.height;
  /** How large the letters of the red box are; 14 or 16 px at 1:1, as the page's are */
  const letters = async () => {
    const [first] = await textsIn(page, await at("red"));
    return first?.font;
  };
  return { drawing, at, high, letters, ...watched };
}
const press = async (page: Page, name: string) => {
  await page.getByRole("button", { name, exact: true }).click();
  await settle(page);
};
const call = async (page: Page, method: "fit" | "zoomIn" | "relayout") => {
  await page.evaluate((method) => {
    (window as unknown as InPage).graph[method]();
  }, method);
  await settle(page);
};
const heights = (page: Page) =>
  page.evaluate(() => [...new Set((window as unknown as InPage).heights)]);

test("a graph that needs less than the limit is seen whole at 1:1, in a drawing of its height", async ({
  page,
}) => {
  const { at, high, letters, errors, violations } = await open(page, "low");
  // Before the first screenshot, whose own style the policy refuses
  expect(await violations()).toEqual([]);
  const [red, blue] = [await at("red"), await at("blue")];
  const needed = blue.top + blue.height + FREE;
  await expect.poll(high).toBeCloseTo(needed, -0.5);
  expect(red.top).toBeGreaterThan(FREE - 2);
  expect(red.top).toBeLessThan(FREE + 2);
  expect(await letters()).toBeCloseTo(16, 1);
  // From the usual height to this one, and no other
  expect((await heights(page)).length).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test("a graph that needs more begins at 1:1 at its top, and the button shows the whole", async ({
  page,
}) => {
  const { at, high, letters } = await open(page, "high");
  await expect.poll(high).toBe(MOST);
  expect(await letters()).toBeCloseTo(16, 1);
  const red = await at("red");
  expect(red.top).toBeGreaterThan(FREE - 2);
  expect(red.top).toBeLessThan(FREE + 45);
  expect((await at("blue")).width).toBe(0);
  await page.getByRole("button", { name: "Show the whole graph" }).click();
  await settle(page);
  expect((await at("blue")).width).toBeGreaterThan(0);
  expect((await at("red")).width).toBeGreaterThan(0);
  await expect.poll(high).toBe(MOST);
  // Laid out anew it begins as at first
  await call(page, "relayout");
  expect(await letters()).toBeCloseTo(16, 1);
  expect((await at("blue")).width).toBe(0);
});

test("the limit is the application's", async ({ page }) => {
  const { high, letters } = await open(page, "high-limit");
  await expect.poll(high).toBe(300);
  expect(await letters()).toBeCloseTo(16, 1);
});

test("the height follows a name that grows, nodes that come and another graph", async ({
  page,
}) => {
  const { high, at, letters } = await open(page, "low");
  const first = (await high())!;
  await press(page, "Longer");
  await expect.poll(high).toBeGreaterThan(first + 30);
  const longer = (await high())!;
  await press(page, "More");
  await expect.poll(high).toBeGreaterThan(longer + 30);
  expect(await letters()).toBeCloseTo(16, 1);
  expect((await at("blue")).width).toBeGreaterThan(0);
  await press(page, "Other");
  await expect.poll(high).toBe(MOST);
  expect(await letters()).toBeCloseTo(16, 1);
  expect((await at("red")).top).toBeLessThan(FREE + 45);
});

test("a view that the user has moved stays as it is where the height changes", async ({
  page,
}) => {
  // Another node at the end of the column, which leaves the others where they are
  const { at, high } = await open(page, "low-own");
  const letters = async () => (await written(page))[0].font;
  await call(page, "zoomIn");
  const size = await letters();
  const first = (await high())!;
  // Down, until the red box is whole in view
  await page.mouse.move(100, 100);
  await page.mouse.down();
  await page.mouse.move(100, 180, { steps: 4 });
  await page.mouse.up();
  const { top } = await atRest(page, () => at("red"));
  await press(page, "More");
  await expect.poll(high).toBeGreaterThan(first + 30);
  expect(size).toBeCloseTo(24, 1);
  expect(await letters()).toBeCloseTo(size, 1);
  expect(top).toBeGreaterThan(20);
  expect(Math.abs((await at("red")).top - top)).toBeLessThan(2);
});

test("a view at the top stays there as the graph grows, and goes back to the whole where there is room again", async ({
  page,
}) => {
  const { at, high, letters } = await open(page, "high");
  const before = await at("red");
  await press(page, "More");
  expect(await letters()).toBeCloseTo(16, 1);
  expect(Math.abs((await at("red")).top - before.top)).toBeLessThan(2);
  await press(page, "Few");
  await expect.poll(high).toBeLessThan(330);
  expect(await letters()).toBeCloseTo(16, 1);
  expect((await at("blue")).width).toBeGreaterThan(0);
});

test("in one column on a narrow page it is as high as the column, or begins at its top", async ({
  page,
}) => {
  const { at, high, letters } = await open(page, "low-narrow");
  const blue = await at("blue");
  await expect.poll(high).toBeCloseTo(blue.top + blue.height + FREE, -0.5);
  expect(await letters()).toBeCloseTo(16, 1);
  await press(page, "Other");
  await expect.poll(high).toBe(MOST);
  expect(await letters()).toBeCloseTo(16, 1);
});

test("two graphs that are not joined have the height of their places, which the height does not change", async ({
  page,
}) => {
  const { high, letters } = await open(page, "low-parts");
  const all = await heights(page);
  expect(all.length).toBeLessThanOrEqual(2);
  const first = await high();
  expect(await letters()).toBeCloseTo(16, 1);
  await call(page, "relayout");
  await expect.poll(high).toBe(first);
});

test("the application's own layout is told a height that does not depend on its answer, and is asked once", async ({
  page,
}) => {
  const { high } = await open(page, "low-own");
  // Five boxes at 60 px, of the height of one line each or two
  await expect.poll(high).toBeGreaterThan(4 * 60 + 37);
  await atRest(page, high);
  const { asked, told } = await page.evaluate(() => {
    const { asked, told } = window as unknown as InPage;
    return { asked, told };
  });
  expect(asked).toBe(1);
  expect(told.height).toBe(720 - 2 * FREE);
});

for (const [why, scene] of [
  ["without the prop", "high-plain"],
  ["for a graph without a box", "high-dots"],
] as const)
  test(`${why} the drawing has its usual height`, async ({ page }) => {
    const { high } = await open(page, scene);
    expect(await high()).toBe(USUAL);
  });

test("where the graph fills the place around it, it goes on doing so", async ({
  page,
}) => {
  const { drawing, at } = await open(page, "high-share");
  const box = (await drawing.boundingBox())!;
  const pane = (await page.locator(".content").boundingBox())!;
  expect(box.height).toBeGreaterThan(pane.height - 60);
  expect(box.height).toBeLessThan(pane.height);
  expect((await at("blue")).width).toBeGreaterThan(0);
});

test("a graph that is shown later has its height then, and asked for later it takes it", async ({
  page,
}) => {
  const { high, letters } = await open(page, "low-hidden");
  await press(page, "Show");
  await expect.poll(high).toBeLessThan(330);
  expect(await letters()).toBeCloseTo(16, 1);
  const content = await high();
  await press(page, "Toggle");
  await expect.poll(high).toBe(USUAL);
  await press(page, "Toggle");
  await expect.poll(high).toBe(content);
});

test("the keyboard brings a box into view that lies further down, and a picture has the whole graph", async ({
  page,
}) => {
  const { at, high } = await open(page, "high");
  const size = await page.evaluate(async () => {
    const { graph } = window as unknown as InPage;
    const { width, height } = await createImageBitmap(
      await graph.toPng({ whole: true }),
    );
    return { width, height };
  });
  expect(size.width).toBeGreaterThan(0);
  expect(await high()).toBe(MOST);
  expect((await at("blue")).width).toBe(0);
  const button = page.getByRole("application").getByRole("button");
  await button.focus();
  await page.keyboard.press("ArrowRight");
  for (let i = 0; i < 45; i += 1) await page.keyboard.press("ArrowDown");
  await settle(page);
  await expect.poll(async () => (await at("blue")).width).toBeGreaterThan(0);
});

test("where the window gets lower and higher again, a view at the top begins there at 1:1", async ({
  page,
}) => {
  const { at, high, letters } = await open(page, "high");
  const top = (await at("red")).top;
  for (const height of [500, 800]) {
    await page.setViewportSize({ width: 1280, height });
    await expect.poll(high).toBe(0.8 * height);
    await expect.poll(async () => (await at("red")).top).toBe(top);
    await expect.poll(letters).toBeCloseTo(16, 1);
  }
});

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("a graph that grows has its new height once its nodes have arrived, and is whole then", async ({
    page,
  }) => {
    const { at, letters } = await open(page, "low");
    await press(page, "Longer");
    await press(page, "More");
    await expect
      .poll(async () => Math.abs((await at("red")).top - FREE))
      .toBeLessThan(2);
    expect((await at("blue")).width).toBeGreaterThan(0);
    expect(await letters()).toBeCloseTo(16, 1);
    expect((await heights(page)).length).toBeLessThanOrEqual(4);
  });
});

for (const limit of ["none", "50%", "0px", "wide"])
  test(`a limit of ${limit}, which is none, counts as not set`, async ({
    page,
  }) => {
    const { drawing, high } = await open(page, "high");
    await drawing.evaluate((element, limit) => {
      element.parentElement!.style.setProperty("--skg-max-height", limit);
    }, limit);
    await settle(page);
    expect(await high()).toBe(MOST);
  });
