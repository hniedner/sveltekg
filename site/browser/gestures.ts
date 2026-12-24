// What the specs about the wheel and fingers share: the page that scrolls (?case=gestures-…) and what is read of it.
import { expect, type Locator, type Page } from "@playwright/test";
import {
  settle,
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
} satisfies Record<string, Rgb>;

export type Id = keyof typeof COLOURS;
const ALL: Id[] = ["a", "b", "c", "d", "e"];

export const spots = (drawing: Locator) => spotsOf(drawing, COLOURS, ALL);

export async function open(page: Page, gestures: "shared" | "default") {
  const { errors, violations } = watch(page);
  await page.goto(`/?case=gestures-${gestures}`);
  const drawing = page.getByRole("img", { name: /^Gestures: / });
  await expect
    .poll(async () => Object.keys(await spots(drawing)), { timeout: 15_000 })
    .toEqual(ALL);
  const home = (await spots(drawing)) as Record<Id, Spot>;
  return { drawing, home, errors, violations };
}

export const events = (page: Page) =>
  page.getByRole("list", { name: "Events" }).getByRole("listitem");

// What the policy refuses from now on, and no hint of the library's, which comes with a <style> element. To be asked
// before the next screenshot: WebKit refuses the style that Playwright puts in the page for one, before now too
export async function policyFrom(
  page: Page,
  violations: () => Promise<unknown[]>,
) {
  await settle(page);
  const before = (await violations()).length;
  return async () => {
    await settle(page);
    await expect(page.locator(".sigma-gesture-hint")).toHaveCount(0);
    await expect
      .poll(async () => (await violations()).slice(before))
      .toEqual([]);
  };
}

export const scrolled = (page: Page) => page.evaluate(() => window.scrollY);

// How wide the graph is shown, as a share of how wide it was: less after a step out, more after one in
export const width = async (drawing: Locator, home: Record<Id, Spot>) => {
  const { a, c } = await spots(drawing);
  return a && c ? (c.x - a.x) / (home.c.x - home.a.x) : undefined;
};

// Turns the wheel over the middle of the drawing: downwards, which scrolls a page down and takes a view further away
export async function wheel(page: Page, drawing: Locator) {
  const box = (await drawing.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 100);
}
