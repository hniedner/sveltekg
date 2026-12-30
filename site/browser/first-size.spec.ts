// A graph that is drawn in a part of the page that is hidden and so has no size, and is seen later
import { expect, test, type Page } from "@playwright/test";
import {
  atRest,
  like,
  picture,
  settle,
  spots as spotsOf,
  spotsIn,
  watch,
  type Rgb,
} from "./page.ts";

const COLOURS = {
  top: [0, 160, 0],
  left: [208, 0, 0],
  right: [0, 0, 208],
} satisfies Record<string, Rgb>;
const IDS = ["top", "left", "right"] as const;

// The first picture alone can take five seconds on a loaded machine
const SLOW = { timeout: 15_000 };

async function seen(page: Page) {
  const drawing = page.getByRole("img", { name: /^Lines: / });
  const read = () => spotsOf(drawing, COLOURS, IDS);
  await expect.poll(async () => Object.keys(await read()), SLOW).toEqual(IDS);
  return atRest(page, read);
}

const show = (page: Page) =>
  page.getByRole("button", { name: "Show the graph" }).click();

async function openHidden(page: Page, name: string) {
  await page.goto(`/?case=${name}`);
  // Long enough for the drawing to be made
  await expect(page.locator("canvas").first()).toBeAttached(SLOW);
  await settle(page);
}

for (const [how, name] of [
  ["at once", "lines-hidden"],
  ["in steps, as a panel that opens", "lines-opening"],
])
  test(`shown ${how} the graph looks as in a page that shows it from the start, laid out for the room it has`, async ({
    page,
  }) => {
    const { errors } = watch(page);
    await page.goto("/?case=lines-column");
    const open = await seen(page);
    // One below the other
    expect(open.top!.y).toBeLessThan(open.left!.y - 30);
    await openHidden(page, name);
    await show(page);
    await expect
      .poll(async () => {
        const shown = await seen(page);
        return Math.max(
          ...IDS.map((id) =>
            Math.hypot(shown[id]!.x - open[id]!.x, shown[id]!.y - open[id]!.y),
          ),
        );
      }, SLOW)
      .toBeLessThan(2);
    expect(errors).toEqual([]);
  });

test("a node that was flown to while the graph was hidden is in the middle once that is shown", async ({
  page,
}) => {
  const { errors } = watch(page);
  await openHidden(page, "lines-far");
  await page.getByRole("button", { name: "Fly to the last" }).click();
  await settle(page);
  await show(page);
  const drawing = page.getByRole("img", { name: /^Lines: / });
  await expect
    .poll(async () => {
      // The only one of that colour
      const { left } = await spotsOf(drawing, COLOURS, ["left"]);
      const { width, height } = (await drawing.boundingBox())!;
      return left && Math.hypot(left.x - width / 2, left.y - height / 2);
    }, SLOW)
    .toBeLessThan(10);
  expect(errors).toEqual([]);
});

// Where the last node is, from the middle, and how much of the other nodes is in view, in pixels
async function around(page: Page) {
  const drawing = page.getByRole("img", { name: /^Lines: / });
  const shown = await picture(drawing);
  const { left } = spotsIn(shown, COLOURS, ["left"]);
  const others = shown.find(like([208, 0, 208])).count;
  const away = left
    ? Math.hypot(left.x - shown.width / 2, left.y - shown.height / 2)
    : Infinity;
  return { away, others };
}

const fly = (page: Page) =>
  page.getByRole("button", { name: "Fly to the last" }).click();

for (const [how, name, prepare] of [
  [
    "while the graph is hidden",
    "lines-own-hidden",
    async (page: Page) => {
      await fly(page);
      await settle(page);
      await show(page);
    },
  ],
  [
    "while a panel slides open",
    "lines-own-opening",
    async (page: Page) => {
      // Both from within the page: on a busy machine the panel is open before a second click of the test's own comes
      const height = await page.evaluate(async () => {
        const press = (name: string) =>
          [...document.querySelectorAll("button")]
            .find((button) => button.textContent.trim() === name)!
            .click();
        press("Show the graph");
        const drawing = document.querySelector(".skg-drawing")!;
        while (drawing.clientHeight < 60)
          await new Promise((next) => requestAnimationFrame(next));
        press("Fly to the last");
        return drawing.clientHeight;
      });
      // On its way still
      expect(height).toBeLessThan(380);
    },
  ],
] as const)
  test(`${how}, a flight in a layout of the application's own comes as close as in a graph that is seen, and no closer`, async ({
    page,
  }) => {
    const { errors } = watch(page);
    await page.goto("/?case=lines-own");
    const drawing = page.getByRole("img", { name: /^Lines: / });
    await expect
      .poll(async () => (await around(page)).others, SLOW)
      .toBeGreaterThan(0);
    // The size at rest
    await atRest(page, () => around(page));
    await fly(page);
    await expect
      .poll(async () => (await around(page)).away, SLOW)
      .toBeLessThan(5);
    const seen = await atRest(page, () => around(page));
    const { height } = (await drawing.boundingBox())!;
    // Some of the others are in view with it, or this would tell nothing of how close it is
    expect(seen.others).toBeGreaterThan(200);

    await openHidden(page, name);
    await prepare(page);
    await expect
      .poll(async () => (await drawing.boundingBox())?.height, SLOW)
      .toBe(height);
    const unlike = async () => {
      const { away, others } = await around(page);
      return Math.max(away / 5, Math.abs(others / seen.others - 1) / 0.1);
    };
    // Within 5 pixels, and a tenth of what is seen of the others
    await expect.poll(unlike, SLOW).toBeLessThan(1);
    await atRest(page, () => around(page));
    expect(await unlike()).toBeLessThan(1);
    expect(errors).toEqual([]);
  });
