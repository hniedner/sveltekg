// What a finger or a pen that turns out to be the page's leaves behind in the drawing: nothing. The gestures themselves
// are gestures-touch.spec.ts.
import { expect, test } from "@playwright/test";
import { events, open, spots, width } from "./gestures.ts";
import { atRest, type Spot } from "./page.ts";
import { finger, penScrolls } from "./touch.ts";

test.use({ hasTouch: true });

const by = ({ x, y }: Spot, dx: number, dy = 0): Spot => ({
  x: x + dx,
  y: y + dy,
});
const GROUND = { x: 300, y: 220 };

for (const gestures of ["default", "shared"] as const)
  test(`${gestures}: after a finger that the browser has taken, two that come at once zoom`, async ({
    page,
  }) => {
    const { drawing, home, errors } = await open(page, gestures);
    await finger(drawing, "start", [GROUND]);
    await finger(drawing, "cancel", [], GROUND);
    const pair = (apart: number) => [by(GROUND, -apart), by(GROUND, apart)];
    await finger(drawing, "start", pair(90), GROUND, 2);
    for (const apart of [80, 70, 60])
      await finger(drawing, "move", pair(apart), GROUND, 2);
    await finger(drawing, "end", [], pair(60)[0]);
    await expect.poll(() => width(drawing, home)).toBeLessThan(0.8);
    expect(errors).toEqual([]);
  });

test("shared: a finger that scrolls the page leaves the focus where it is, and a tap or a long press takes it", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, home, errors } = await open(page, "shared");
  await page.clock.pauseAt(Date.now() + 60_000);
  const elsewhere = page.getByRole("button", { name: "Shared gestures" });
  const node = page.getByRole("application").getByRole("button");
  await elsewhere.focus();
  await finger(drawing, "start", [home.a]);
  await finger(drawing, "move", [by(home.a, 0, -4)]);
  await finger(drawing, "cancel", [], by(home.a, 0, -4));
  await expect(elsewhere).toBeFocused();
  await drawing.tap({ position: home.a });
  await expect(node).toBeFocused();
  await elsewhere.focus();
  await finger(drawing, "start", [home.b]);
  await page.clock.runFor(700);
  await expect(node).toBeFocused();
  expect(errors).toEqual([]);
});

for (const gestures of ["default", "shared"] as const)
  test(`${gestures}: after a pen that the browser has taken, the mouse that comes over the drawing moves nothing`, async ({
    page,
  }) => {
    const { drawing, home, errors } = await open(page, gestures);
    await penScrolls(drawing, GROUND);
    const after = await atRest(page, () => spots(drawing));
    if (gestures === "shared") expect(after).toEqual(home);
    const { x, y } = (await drawing.boundingBox())!;
    await page.mouse.move(x + 200, y + 200);
    await page.mouse.move(x + 320, y + 240, { steps: 4 });
    await expect.poll(() => atRest(page, () => spots(drawing))).toEqual(after);
    await expect(events(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

test("default: a finger that the browser has taken where it came down is no click", async ({
  page,
}) => {
  const { drawing, home, errors } = await open(page, "default");
  await finger(drawing, "start", [home.a]);
  await finger(drawing, "cancel", [], home.a);
  // Clicks are told in their order, so one of the first finger would stand before this one
  await finger(drawing, "start", [home.b]);
  await finger(drawing, "end", [], home.b);
  await expect(events(page)).toHaveText(["click b"]);
  expect(errors).toEqual([]);
});

test("shared: the finger that has asked for a menu does not scroll the page, and the next one does", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, home, errors } = await open(page, "shared");
  await page.clock.pauseAt(Date.now() + 60_000);
  await finger(drawing, "start", [home.a]);
  await page.clock.runFor(700);
  await expect(events(page)).toHaveText(["menu a"]);
  expect(await finger(drawing, "move", [by(home.a, 0, 60)])).toBe(true);
  await finger(drawing, "end", [], by(home.a, 0, 60));
  await finger(drawing, "start", [home.a]);
  expect(await finger(drawing, "move", [by(home.a, 0, 60)])).toBe(false);
  expect(errors).toEqual([]);
});

test("shared: after a right click on a node a finger scrolls the page and does not drag that node", async ({
  page,
}) => {
  const { drawing, home, errors } = await open(page, "shared");
  const { x, y } = (await drawing.boundingBox())!;
  await page.mouse.click(x + home.e.x, y + home.e.y, { button: "right" });
  await expect(events(page)).toHaveText(["menu e"]);
  const prevented = [await finger(drawing, "start", [GROUND])];
  for (const far of [20, 40, 60])
    prevented.push(await finger(drawing, "move", [by(GROUND, 0, -far)]));
  prevented.push(await finger(drawing, "end", [], by(GROUND, 0, -60)));
  expect(prevented).not.toContain(true);
  await expect.poll(() => atRest(page, () => spots(drawing))).toEqual(home);
  expect(errors).toEqual([]);
});
