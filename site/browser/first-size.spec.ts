// A graph that is drawn in a part of the page that is hidden and so has no size, and is seen later
import { expect, test, type Page } from "@playwright/test";
import { atRest, settle, spots as spotsOf, watch, type Rgb } from "./page.ts";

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
