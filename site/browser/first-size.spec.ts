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

test("once it is shown the graph looks as in a page that shows it from the start, laid out for the room it has", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.goto("/?case=lines-column");
  const open = await seen(page);
  // One below the other
  expect(open.top!.y).toBeLessThan(open.left!.y - 30);
  await page.goto("/?case=lines-hidden");
  // Long enough for the drawing to be made
  await expect(page.locator("canvas").first()).toBeAttached(SLOW);
  await settle(page);
  await page.getByRole("button", { name: "Show the graph" }).click();
  const shown = await seen(page);
  for (const id of IDS)
    expect(
      Math.hypot(shown[id]!.x - open[id]!.x, shown[id]!.y - open[id]!.y),
    ).toBeLessThan(2);
  expect(errors).toEqual([]);
});
