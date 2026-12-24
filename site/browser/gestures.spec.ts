// The wheel and the mouse, where the drawing keeps the gestures and where it shares them with the page. Fingers are
// gestures-touch.spec.ts.
import { expect, test, type Page } from "@playwright/test";
import {
  events,
  open,
  policyFrom,
  scrolled,
  spots,
  wheel,
  width,
} from "./gestures.ts";
import { atRest, drag, settle } from "./page.ts";

// Whether each wheel event since has had the browser's own action prevented: scrolling, and with Ctrl the page's zoom
async function hearWheels(page: Page) {
  await page.evaluate(() => {
    const heard: Event[] = [];
    Object.assign(window, { heard });
    window.addEventListener("wheel", (event) => heard.push(event), {
      capture: true,
    });
  });
  return () =>
    page.evaluate(() =>
      (window as unknown as { heard: Event[] }).heard.map(
        (event) => event.defaultPrevented,
      ),
    );
}

test("with no `gestures` given, the wheel over the drawing zooms and the page does not scroll", async ({
  page,
}) => {
  const { drawing, home, errors } = await open(page, "default");
  await wheel(page, drawing);
  await expect.poll(() => width(drawing, home)).toBeLessThan(0.8);
  await expect.poll(() => scrolled(page)).toBe(0);
  expect(errors).toEqual([]);
});

test("shared: a plain wheel over the drawing scrolls the page and does not zoom, with no hint of the library's and no policy violation", async ({
  page,
}) => {
  const { drawing, home, errors, violations } = await open(page, "shared");
  const keptPolicy = await policyFrom(page, violations);
  await wheel(page, drawing);
  await expect.poll(() => scrolled(page)).toBeGreaterThan(0);
  await keptPolicy();
  await expect.poll(() => atRest(page, () => spots(drawing))).toEqual(home);
  expect(errors).toEqual([]);
});

for (const key of ["Control", "Meta"]) {
  test(`shared: the wheel with ${key} zooms, and the page neither scrolls nor zooms`, async ({
    page,
  }) => {
    const { drawing, home, errors } = await open(page, "shared");
    const prevented = await hearWheels(page);
    await page.keyboard.down(key);
    await wheel(page, drawing);
    await page.keyboard.up(key);
    await expect.poll(() => width(drawing, home)).toBeLessThan(0.8);
    await expect.poll(prevented).toEqual([true]);
    await expect.poll(() => scrolled(page)).toBe(0);
    expect(errors).toEqual([]);
  });
}

test("shared: the mouse drags the ground, which moves the view, and a node, which moves alone", async ({
  page,
}) => {
  const { drawing, home, errors } = await open(page, "shared");
  await drag(page, drawing, { x: 30, y: 20 });
  await expect
    .poll(async () => Math.round((await spots(drawing)).e!.x - home.e.x))
    .toBeGreaterThan(20);
  const panned = await atRest(page, () => spots(drawing));
  await drag(page, drawing, { x: 0, y: 40 }, panned.e);
  await expect
    .poll(async () => (await spots(drawing)).e!.y - panned.e!.y)
    .toBeGreaterThan(30);
  await expect.poll(async () => (await spots(drawing)).c).toEqual(panned.c);
  await expect(events(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("shared: the zoom buttons and the keyboard zoom as before", async ({
  page,
}) => {
  const { drawing, home, errors } = await open(page, "shared");
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect.poll(() => width(drawing, home)).toBeLessThan(0.8);
  await page.getByRole("application").getByRole("button").press("+");
  await expect.poll(() => width(drawing, home)).toBeGreaterThan(0.95);
  expect(errors).toEqual([]);
});

test("`gestures` that changes holds from the next gesture on, and no node or view moves with the change", async ({
  page,
}) => {
  const { drawing, home, errors } = await open(page, "default");
  // A node of the user's own place and a view of the user's own: a graph that were drawn anew would have neither
  await drag(page, drawing, { x: 0, y: 40 }, home.e);
  await wheel(page, drawing);
  await expect.poll(() => width(drawing, home)).toBeLessThan(0.8);
  const before = await atRest(page, () => spots(drawing));
  await page.getByRole("button", { name: "Shared gestures" }).click();
  await page.mouse.move(1, 1);
  await settle(page);
  await expect.poll(() => spots(drawing)).toEqual(before);
  await wheel(page, drawing);
  await expect.poll(() => scrolled(page)).toBeGreaterThan(0);
  await expect.poll(() => atRest(page, () => spots(drawing))).toEqual(before);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => scrolled(page)).toBe(0);
  await page.getByRole("button", { name: "Drawing gestures" }).click();
  await expect.poll(() => spots(drawing)).toEqual(before);
  await wheel(page, drawing);
  await expect
    .poll(async () => (await width(drawing, home))!)
    .toBeLessThan(0.5);
  await expect.poll(() => scrolled(page)).toBe(0);
  expect(errors).toEqual([]);
});
