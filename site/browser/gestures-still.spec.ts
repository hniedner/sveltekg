// Where nothing is to glide: the view stands where a drag has left it, and a double click or tap zooms at once. The wheel
// still glides, since the drawing library cannot be told otherwise.
import { isDeepStrictEqual } from "node:util";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { open, spots } from "./gestures.ts";
import { MOTION, type Spot } from "./page.ts";
import { finger } from "./touch.ts";

const GROUND = { x: 300, y: 220 };
const BY = { x: 40, y: -30 };

// A drag of the ground that is let go while it moves. All in one task: however slow the machine, no time passes between the
// last movement and the release, after which the library would take the view to be at rest
const flick = (drawing: Locator) =>
  drawing.evaluate(
    (element, { from, by }) => {
      const { left, top } = element.getBoundingClientRect();
      const target = element.querySelector(".sigma-mouse")!;
      const send = (type: string, part: number, buttons: number) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            clientX: left + from.x + part * by.x,
            clientY: top + from.y + part * by.y,
            ...{ pointerType: "mouse", pointerId: 1, isPrimary: true },
            ...{ button: type === "pointermove" ? -1 : 0, buttons },
            ...{ bubbles: true, cancelable: true },
          }),
        );
      send("pointerdown", 0, 1);
      for (const part of [0.1, 0.4, 0.7, 1]) send("pointermove", part, 1);
      send("pointerup", 1, 0);
    },
    { from: GROUND, by: BY },
  );

// The page's time stands still from here on, so a glide goes only as far as the test lets it
async function openPaused(page: Page) {
  await page.clock.install();
  const opened = await open(page, "default");
  await page.clock.pauseAt(Date.now() + 60_000);
  return opened;
}

// Where the nodes are three frames after something is done, and a second later. By then any glide is at its end, and a
// press is no second click to the library
async function after(page: Page, drawing: Locator, act: () => Promise<void>) {
  await act();
  await page.clock.runFor(50);
  const first = await spots(drawing);
  await page.clock.runFor(1000);
  return { first, last: await spots(drawing) };
}

const moved = (to: Partial<Record<string, Spot>>, from: Spot) => ({
  x: Math.round(to.e!.x - from.x),
  y: Math.round(to.e!.y - from.y),
});

for (const [why, prepare, isStill] of MOTION)
  test(`${why}: after a drag that is let go in movement the view ${isStill ? "stands where the pointer left it" : "runs on"}`, async ({
    page,
  }) => {
    await prepare(page);
    const { drawing, home, errors } = await openPaused(page);
    const { first, last } = await after(page, drawing, () => flick(drawing));
    const far = moved(last, home.e);
    expect(isDeepStrictEqual(first, last)).toBe(isStill);
    if (isStill) {
      expect(Math.abs(far.x - BY.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(far.y - BY.y)).toBeLessThanOrEqual(1);
    } else {
      expect(far.x).toBeGreaterThan(BY.x + 10);
      expect(far.y).toBeLessThan(BY.y - 10);
    }
    expect(errors).toEqual([]);
  });

const TWICE: readonly (readonly [
  string,
  (drawing: Locator) => Promise<void>,
])[] = [
  ["click", (drawing) => drawing.dblclick({ position: GROUND })],
  [
    "tap",
    async (drawing) => {
      for (let taps = 0; taps < 2; taps += 1) {
        await finger(drawing, "start", [GROUND]);
        await finger(drawing, "end", [], GROUND);
      }
    },
  ],
];

for (const [why, prepare, isStill] of MOTION)
  for (const [what, twice] of TWICE)
    test(`${why}: a double ${what} zooms ${isStill ? "at once" : "in a glide"}`, async ({
      page,
    }) => {
      await prepare(page);
      const { drawing, home, errors } = await openPaused(page);
      const { first, last } = await after(page, drawing, () => twice(drawing));
      expect(isDeepStrictEqual(first, last)).toBe(isStill);
      expect(last).not.toEqual(home);
      expect(errors).toEqual([]);
    });

test("a preference that changes while the page is open holds from the next drag on", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { drawing, home, errors } = await openPaused(page);
  const { last: before } = await after(page, drawing, () => flick(drawing));
  expect(moved(before, home.e).x).toBeGreaterThan(BY.x + 10);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { last } = await after(page, drawing, () => flick(drawing));
  const far = moved(last, before.e!);
  expect(Math.abs(far.x - BY.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(far.y - BY.y)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
