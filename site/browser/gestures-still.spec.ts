// Where nothing is to glide: the view stands where a drag has left it, and a double click or tap zooms at once. The wheel
// still glides, since the drawing library cannot be told otherwise.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { open, spots } from "./gestures.ts";
import { atRest, MOTION, settle, STILL, type Spot } from "./page.ts";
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

// Longer than any glide
const glideEnds = (page: Page) =>
  page.evaluate(() => new Promise((done) => setTimeout(done, 300)));

// Where the nodes are right after something is done, and 300 ms later, when any glide is at its end
async function after(page: Page, drawing: Locator, act: () => Promise<void>) {
  await act();
  await settle(page);
  const first = await spots(drawing);
  await glideEnds(page);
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
    const { drawing, home, errors } = await open(page, "default");
    const { first, last } = await after(page, drawing, () => flick(drawing));
    const far = moved(last, home.e);
    if (isStill) {
      expect(last).toEqual(first);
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

for (const [why, prepare] of STILL)
  for (const [what, twice] of TWICE)
    test(`${why}: a double ${what} zooms at once`, async ({ page }) => {
      await prepare(page);
      const { drawing, home, errors } = await open(page, "default");
      const { first, last } = await after(page, drawing, () => twice(drawing));
      expect(last).toEqual(first);
      expect(last).not.toEqual(home);
      expect(errors).toEqual([]);
    });

test("a preference that changes while the page is open holds from the next drag on", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { drawing, home, errors } = await open(page, "default");
  await flick(drawing);
  const before = await atRest(page, () => spots(drawing));
  expect(moved(before, home.e).x).toBeGreaterThan(BY.x + 10);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await flick(drawing);
  await glideEnds(page);
  const far = moved(await spots(drawing), before.e!);
  expect(Math.abs(far.x - BY.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(far.y - BY.y)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
