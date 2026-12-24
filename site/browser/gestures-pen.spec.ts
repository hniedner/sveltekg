// A pen on the drawing. A tablet's browser sends the events of a finger for it as well, after its own (Chromium's
// pointer_event_manager.cc): one tap is one all the same. The events are made; no real pen has been here.
import { expect, test, type Locator } from "@playwright/test";
import { events, open, spots, width } from "./gestures.ts";
import { atRest, type Spot } from "./page.ts";
import { finger, pen, tabletPen } from "./touch.ts";

test.use({ hasTouch: true });

const by = ({ x, y }: Spot, dx: number, dy = 0): Spot => ({
  x: x + dx,
  y: y + dy,
});
const GROUND = { x: 300, y: 220 };

async function tap(drawing: Locator, at: Spot, trembles = false) {
  await tabletPen(drawing, "start", at);
  for (const by of trembles ? [1, 2, 1, 2, 1] : [])
    await tabletPen(drawing, "move", { x: at.x + by, y: at.y });
  await tabletPen(drawing, "end", at);
}

for (const gestures of ["default", "shared"] as const) {
  test(`${gestures}: a tap with a tablet's pen is one click, and one of a finger after it too`, async ({
    page,
  }) => {
    await page.clock.install();
    const { drawing, home, errors } = await open(page, gestures);
    await page.clock.pauseAt(Date.now() + 60_000);
    await tap(drawing, home.a);
    await page.clock.runFor(1000);
    await expect(events(page)).toHaveText(["click a"]);
    // No hand holds it quite still
    await tap(drawing, home.c, true);
    await page.clock.runFor(1000);
    await expect(events(page)).toHaveText(["click a", "click c"]);
    await finger(drawing, "start", [home.b]);
    await finger(drawing, "end", [], home.b);
    await page.clock.runFor(1000);
    await expect(events(page)).toHaveText(["click a", "click c", "click b"]);
    expect(errors).toEqual([]);
  });

  test(`${gestures}: two quick taps with a tablet's pen are two clicks and come closer`, async ({
    page,
  }) => {
    const { drawing, home, errors } = await open(page, gestures);
    await tap(drawing, home.b);
    await tap(drawing, home.b);
    await expect(events(page)).toHaveText(["click b", "click b"]);
    await expect
      .poll(async () => (await atRest(page, () => spots(drawing))).e?.y ?? 999)
      .toBeGreaterThan(home.e.y + 20);
    expect(errors).toEqual([]);
  });

  test(`${gestures}: a long press with a tablet's pen asks for one menu, also where the browser asks as well, and is no click`, async ({
    page,
  }) => {
    await page.clock.install();
    const { drawing, home, errors } = await open(page, gestures);
    await page.clock.pauseAt(Date.now() + 60_000);
    await tabletPen(drawing, "start", home.a);
    await page.clock.runFor(700);
    await drawing.locator(".sigma-mouse").dispatchEvent("contextmenu");
    await tabletPen(drawing, "end", home.a);
    await page.clock.runFor(1000);
    await expect(events(page)).toHaveText(["menu a"]);
    expect(errors).toEqual([]);
  });

  test(`${gestures}: a pen without a finger's events is one click a tap`, async ({
    page,
  }) => {
    await page.clock.install();
    const { drawing, home, errors } = await open(page, gestures);
    await page.clock.pauseAt(Date.now() + 60_000);
    await pen(drawing, "down", home.a);
    await pen(drawing, "up", home.a);
    await page.clock.runFor(1000);
    // A finger that comes where that pen was is none of its events
    await finger(drawing, "start", [home.a]);
    await finger(drawing, "end", [], home.a);
    await page.clock.runFor(1000);
    await expect(events(page)).toHaveText(["click a", "click a"]);
    expect(errors).toEqual([]);
  });

  test(`${gestures}: a finger beside a tablet's pen zooms with it, and neither is a click`, async ({
    page,
  }) => {
    const { drawing, home, errors } = await open(page, gestures);
    const pair = (apart: number) => [by(GROUND, -apart), by(GROUND, apart)];
    await tabletPen(drawing, "start", pair(90)[0]);
    await finger(drawing, "start", pair(90));
    for (const apart of [80, 70, 60])
      expect(await finger(drawing, "move", pair(apart))).toBe(true);
    await finger(drawing, "end", [], pair(60)[0]);
    await expect.poll(() => width(drawing, home)).toBeLessThan(0.8);
    await expect(events(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("a tablet's pen moves the view as far as it goes, and with shared gestures leaves the scroll to the page", async ({
  page,
}) => {
  const { drawing, home, errors } = await open(page, "default");
  const stroke = async () => {
    const kept = [await tabletPen(drawing, "start", GROUND)];
    for (const far of [10, 20, 30, 40])
      kept.push(await tabletPen(drawing, "move", by(GROUND, 0, far)));
    // It rests, so that the view does not glide on
    await atRest(page, () => spots(drawing));
    kept.push(await tabletPen(drawing, "end", by(GROUND, 0, 40)));
    return kept;
  };
  expect(await stroke()).not.toContain(false);
  const moved = await atRest(page, () => spots(drawing));
  expect(Math.abs(moved.b!.y - home.b.y - 40)).toBeLessThan(4);
  await page.getByRole("button", { name: "Shared gestures" }).click();
  expect(await stroke()).not.toContain(true);
  await expect.poll(() => atRest(page, () => spots(drawing))).toEqual(moved);
  expect(errors).toEqual([]);
});

test("a finger that comes down elsewhere does not take a node from a pen that drags it", async ({
  page,
}) => {
  const { drawing, home, errors } = await open(page, "default");
  await pen(drawing, "down", home.e);
  await pen(drawing, "move", by(home.e, 1));
  await pen(drawing, "move", by(home.e, 30));
  await finger(drawing, "start", [GROUND]);
  await finger(drawing, "end", [], GROUND);
  await pen(drawing, "move", by(home.e, 60));
  await pen(drawing, "up", by(home.e, 60));
  await expect
    .poll(async () => (await spots(drawing)).e!.x - home.e.x)
    .toBeGreaterThan(50);
  expect(errors).toEqual([]);
});
