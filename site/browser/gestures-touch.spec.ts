// Fingers, where the drawing shares the gestures with the page (the wheel is gestures.spec.ts). Each engine takes the
// events that are made (touch.ts): whether their default, the scroll, is prevented. Chromium alone can also move fingers
// of its own, which do scroll the page.
import { expect, test, type Locator } from "@playwright/test";
import {
  events,
  open,
  policyFrom,
  scrolled,
  spots,
  width,
} from "./gestures.ts";
import { atRest, drag, settle, type Spot } from "./page.ts";
import { finger, swipe } from "./touch.ts";

test.use({ hasTouch: true });

const by = ({ x, y }: Spot, dx: number, dy = 0): Spot => ({
  x: x + dx,
  y: y + dy,
});
// On the ground between the two rows of nodes
const GROUND = { x: 300, y: 220 };
const UPWARDS = [0, 20, 40, 60, 80, 100].map((far) => by(GROUND, 0, -far));

// What a browser asks before it scrolls, of what is under the finger and of all around that
const touched = (drawing: Locator, at: Spot) =>
  drawing.evaluate((element, { x, y }) => {
    const { left, top } = element.getBoundingClientRect();
    const under = document.elementFromPoint(left + x, top + y);
    for (let it = under; it; it = it.parentElement)
      if (getComputedStyle(it).touchAction === "none") return "stays";
    return "scrolls";
  }, at);

test("shared: one finger scrolls the page and does not move the view, with no hint of the library's and no policy violation", async ({
  page,
  browserName,
}) => {
  const { drawing, home, errors, violations } = await open(page, "shared");
  const keptPolicy = await policyFrom(page, violations);
  if (browserName === "chromium") {
    await swipe(
      drawing,
      UPWARDS.map((spot) => [spot]),
    );
    await expect.poll(() => scrolled(page)).toBeGreaterThan(0);
  }
  await expect.poll(() => touched(drawing, GROUND)).toBe("scrolls");
  const prevented = [await finger(drawing, "start", [GROUND])];
  for (const spot of UPWARDS.slice(1))
    prevented.push(await finger(drawing, "move", [spot]));
  prevented.push(await finger(drawing, "end", [], UPWARDS.at(-1)));
  expect(prevented).not.toContain(true);
  await keptPolicy();
  await expect.poll(() => atRest(page, () => spots(drawing))).toEqual(home);
  await expect(events(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("shared: one finger on a node scrolls the page and does not drag the node, which the mouse does after it", async ({
  page,
  browserName,
}) => {
  const { drawing, home, errors } = await open(page, "shared");
  const path = [0, 20, 40, 60, 80, 100].map((far) => by(home.e, 0, -far));
  if (browserName === "chromium") {
    await swipe(
      drawing,
      path.map((spot) => [spot]),
    );
    await expect.poll(() => scrolled(page)).toBeGreaterThan(0);
    // The page glides on after a swipe, so it is brought back until it stays at its top
    await expect
      .poll(async () => {
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle(page);
        return scrolled(page);
      })
      .toBe(0);
  }
  const prevented = [await finger(drawing, "start", [home.e])];
  for (const spot of path.slice(1))
    prevented.push(await finger(drawing, "move", [spot]));
  prevented.push(await finger(drawing, "end", [], path.at(-1)));
  expect(prevented).not.toContain(true);
  await expect.poll(() => atRest(page, () => spots(drawing))).toEqual(home);
  await expect(events(page)).toHaveCount(0);
  await drag(page, drawing, { x: 0, y: -40 }, home.e);
  await expect
    .poll(async () => home.e.y - (await spots(drawing)).e!.y)
    .toBeGreaterThan(30);
  await expect.poll(async () => (await spots(drawing)).a).toEqual(home.a);
  expect(errors).toEqual([]);
});

test("shared: two fingers move and zoom the view, and the page does not scroll", async ({
  page,
  browserName,
}) => {
  const { drawing, home, errors } = await open(page, "shared");
  // They close by a third around a point that moves to the right
  const pair = (step: number): Spot[] => {
    const middle = by(GROUND, 6 * step);
    return [by(middle, -90 + 6 * step), by(middle, 90 - 6 * step)];
  };
  const steps = [0, 1, 2, 3, 4, 5].map(pair);
  if (browserName === "chromium") await swipe(drawing, steps);
  else {
    await finger(drawing, "start", steps[0]);
    for (const step of steps.slice(1))
      expect(await finger(drawing, "move", step)).toBe(true);
    await finger(drawing, "end", [], steps.at(-1)![0]);
  }
  await expect.poll(() => width(drawing, home)).toBeLessThan(0.8);
  // The point between them has gone 30 pixels to the right, and what was there with it
  await expect
    .poll(async () => {
      const { b } = await atRest(page, () => spots(drawing));
      const wanted = GROUND.x + 30 + ((home.b.x - GROUND.x) * 2) / 3;
      return Math.abs(b!.x - wanted);
    })
    .toBeLessThan(8);
  await expect.poll(() => scrolled(page)).toBe(0);
  await expect(events(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("with no `gestures` given: two fingers zoom the view and drag no node, also where the first is on one", async ({
  page,
}) => {
  const { drawing, home, errors } = await open(page, "default");
  const other = by(home.e, 60, 60);
  await finger(drawing, "start", [home.e]);
  await finger(drawing, "start", [home.e, other]);
  for (const far of [15, 30, 45, 60])
    await finger(drawing, "move", [home.e, by(other, far, far)]);
  await finger(drawing, "end", [home.e], by(other, 60, 60));
  await finger(drawing, "end", [], home.e);
  await expect.poll(() => width(drawing, home)).toBeGreaterThan(1.5);
  // What is under a finger that stays, stays there with all around it
  const now = await atRest(page, () => spots(drawing));
  const share = ({ a, b, e }: typeof home) => (e.x - a.x) / (b.x - a.x);
  expect(share(now as typeof home)).toBeCloseTo(share(home), 1);
  expect(errors).toEqual([]);
});

for (const [gestures, what, moves] of [
  ["default", "with no `gestures` given: the finger that stays", true],
  ["shared", "shared: the finger that stays", false],
] as const)
  test(`${what} on the drawing after a zoom with two ${moves ? "moves the view on" : "does not move the view"}`, async ({
    page,
  }) => {
    const { drawing, home, errors } = await open(page, gestures);
    const [stays, goes] = [GROUND, by(GROUND, 100)];
    await finger(drawing, "start", [stays]);
    await finger(drawing, "start", [stays, goes]);
    for (const far of [20, 40, 60])
      await finger(drawing, "move", [stays, by(goes, far)]);
    await expect.poll(() => width(drawing, home)).toBeGreaterThan(1.2);
    await finger(drawing, "end", [stays], by(goes, 60));
    const before = await atRest(page, () => spots(drawing));
    for (const far of [10, 20, 30, 40])
      await finger(drawing, "move", [by(stays, 0, far)]);
    const moved = await atRest(page, () => spots(drawing));
    await finger(drawing, "end", [], by(stays, 0, 40));
    // As far as the finger
    expect(Math.round((moved.c!.y - before.c!.y) / 10)).toBe(moves ? 4 : 0);
    expect(Math.round((moved.c!.x - before.c!.x) / 10)).toBe(0);
    await expect.poll(() => atRest(page, () => spots(drawing))).toEqual(moved);
    expect(errors).toEqual([]);
  });

test("shared: a long press on a node asks for its menu and is no click, and a tap on it is one", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, home, errors } = await open(page, "shared");
  await page.clock.pauseAt(Date.now() + 60_000);
  await finger(drawing, "start", [home.a]);
  await page.clock.runFor(700);
  await expect(events(page)).toHaveText(["menu a"]);
  await finger(drawing, "end", [], home.a);
  await page.clock.runFor(1000);
  await expect(events(page)).toHaveText(["menu a"]);
  await drawing.tap({ position: home.a });
  await page.clock.runFor(1000);
  await expect(events(page)).toHaveText(["menu a", "click a"]);
  expect(errors).toEqual([]);
});

test("shared: a finger that the browser takes to scroll the page is no click and asks for no menu", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, home, errors } = await open(page, "shared");
  await page.clock.pauseAt(Date.now() + 60_000);
  // As a browser does once it scrolls: the finger's events end with a cancel, a few pixels from where it came down
  for (const at of [home.a, GROUND]) {
    await finger(drawing, "start", [at]);
    await finger(drawing, "move", [by(at, 0, -4)]);
    await finger(drawing, "cancel", [], by(at, 0, -4));
    await page.clock.runFor(1000);
  }
  await expect(events(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});
