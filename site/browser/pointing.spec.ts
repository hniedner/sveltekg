// Which node the application is told of as pointed at, and which one looks so, with a real pointer and keyboard. The
// cases without a browser: src/lib/pointing.test.ts
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  like,
  picture,
  settle,
  spots as spotsOf,
  watch,
  type Rgb,
  type Spot,
} from "./page.ts";
import { finger, penOver, penScrolls } from "./touch.ts";

const COLOURS = {
  a: [208, 0, 0],
  b: [0, 0, 208],
  c: [0, 160, 0],
  d: [208, 0, 208],
  e: [0, 160, 160],
  f: [128, 96, 64],
} satisfies Record<string, Rgb>;
type Id = keyof typeof COLOURS;
const ALL = Object.keys(COLOURS) as Id[];
const HOVERED: Rgb = [17, 24, 39];

const spots = (drawing: Locator) => spotsOf(drawing, COLOURS, ALL);

async function open(page: Page, query = "point") {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Pointing: / });
  await expect.poll(async () => Object.keys(await spots(drawing))).toEqual(ALL);
  const home = (await spots(drawing)) as Record<Id, Spot>;
  const { x, y } = (await drawing.boundingBox())!;
  /** The mouse goes there in the drawing */
  const to = (spot: Spot) => page.mouse.move(x + spot.x, y + spot.y);
  /** The nodes with the border of a hovered one */
  const looks = async () => {
    const shown = await picture(drawing);
    const now = await spots(drawing);
    return ALL.filter((id) => {
      const at = now[id];
      if (!at) return false;
      let count = 0;
      for (let dy = -30; dy <= 30; dy += 1)
        for (let dx = -30; dx <= 30; dx += 1)
          if (like(HOVERED)(shown.at(at.x + dx, at.y + dy))) count += 1;
      return count > 20;
    });
  };
  return { drawing, errors, home, to, looks };
}

const told = (page: Page) =>
  page.getByRole("list", { name: "Told" }).getByRole("listitem");

// The mouse stays where it is
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).dispatchEvent("click");

const EMPTY = { x: 5, y: 5 };

test("the node the mouse comes to is told once and looks so, and none when it leaves", async ({
  page,
}) => {
  const { errors, home, to, looks } = await open(page);
  await to(home.a);
  await expect(told(page)).toHaveText(["a"]);
  await expect.poll(looks).toEqual(["a"]);
  await to({ x: home.a.x + 3, y: home.a.y + 3 });
  await to(EMPTY);
  await expect(told(page)).toHaveText(["a", "none"]);
  await expect.poll(looks).toEqual([]);
  await to(home.b);
  await expect(told(page)).toHaveCount(3);
  await page.mouse.move(0, 0);
  await expect(told(page)).toHaveText(["a", "none", "b", "none"]);
  expect(errors).toEqual([]);
});

test("a node that passes under a mouse at rest while the view glides is not told, the one it ends on is, once", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, errors, home, to, looks } = await open(page);
  const { width, height } = (await drawing.boundingBox())!;
  await page.clock.pauseAt(Date.now() + 60_000);
  // Frame by frame, each with the time that the browser needs to look what is under the pointer
  const run = async (frames: number) => {
    for (let i = 0; i < frames; i += 1) await page.clock.runFor(16);
  };
  // Where the flight brings nodes in between
  await press(page, "Fly to a");
  const between: Spot[] = [];
  for (let i = 0; i < 6; i += 1) {
    await run(3);
    between.push(...Object.values(await spots(drawing)));
  }
  await run(50);
  const end = await spots(drawing);
  expect(Math.hypot(end.a!.x - width / 2, end.a!.y - height / 2)).toBeLessThan(
    5,
  );
  await press(page, "Show it whole");
  await run(20);
  // There is none before and after it, wherever nodes are drawn larger then
  const passing = between.find((spot) =>
    [...Object.values(home), ...Object.values(end)].every(
      ({ x, y }) => Math.hypot(spot.x - x, spot.y - y) > 45,
    ),
  )!;
  await to(passing);
  await run(20);
  await press(page, "Fly to a");
  await run(60);
  await expect(told(page)).toHaveText([]);

  // The mouse itself comes to a node that is still on its way
  await press(page, "Show it whole");
  await run(20);
  await press(page, "Fly to a");
  await run(18);
  // It goes along with it: how many frames the browser takes to look what is there is its own
  await expect
    .poll(async () => {
      await to((await spots(drawing)).b!);
      await run(1);
      return told(page).allTextContents();
    })
    .toEqual(["b"]);
  const { b } = await spots(drawing);
  await run(1);
  expect((await spots(drawing)).b).not.toEqual(b);
  await run(60);

  // And at rest it is over the one that has come to it
  await press(page, "Show it whole");
  await run(20);
  await to({ x: width / 2, y: height / 2 });
  await run(20);
  const before = await told(page).count();
  await press(page, "Fly to a");
  await run(60);
  await expect(told(page)).toHaveCount(before + 1);
  await expect(told(page).last()).toHaveText("a");
  await expect.poll(looks).toEqual(["a"]);
  expect(errors).toEqual([]);
});

test("a pointed node that is hidden is told as none, and not told again when it is shown after the mouse has gone", async ({
  page,
}) => {
  const { drawing, errors, home, to } = await open(page);
  await to(home.a);
  await expect(told(page)).toHaveText(["a"]);
  await press(page, "Hide a");
  await expect(told(page)).toHaveText(["a", "none"]);
  await to(EMPTY);
  await settle(page);
  await press(page, "Show all");
  await expect(drawing).toHaveAccessibleName(/6 nodes/);
  await to({ x: 8, y: 8 });
  // Longer than the drawing takes to be at rest
  for (let i = 0; i < 20; i += 1) await settle(page);
  await expect(told(page)).toHaveText(["a", "none"]);
  expect(errors).toEqual([]);
});

test("a dragged node stays the pointed one, and none is once it is let go outside the drawing", async ({
  page,
}) => {
  const { errors, home, to } = await open(page);
  await to(home.a);
  await page.mouse.down();
  await to({ x: home.a.x + 3, y: home.a.y + 3 });
  await to({ x: home.a.x + 60, y: home.a.y + 40 });
  await settle(page);
  await expect(told(page)).toHaveText(["a"]);
  await to({ x: home.a.x, y: -20 });
  await page.mouse.up();
  await expect(told(page)).toHaveText(["a", "none"]);
  expect(errors).toEqual([]);
});

test("the last of the mouse and the keyboard's ring is told, and the other one when that ends; the focus after a click has no ring", async ({
  page,
  browserName,
}) => {
  // WebKit, as Safari, takes Tab to every control only with Alt
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const { errors, home, to } = await open(page);
  await to(home.a);
  await expect(told(page)).toHaveText(["a"]);
  await page.mouse.down();
  await page.mouse.up();
  await page.keyboard.press("ArrowRight");
  await expect(told(page)).toHaveText(["a", "b"]);
  await page.keyboard.press(tab);
  await expect(told(page)).toHaveText(["a", "b", "a"]);
  await to(EMPTY);
  await expect(told(page)).toHaveText(["a", "b", "a", "none"]);
  // Back by the keyboard, to the node it was on
  await page.keyboard.press(`Shift+${tab}`);
  await expect(told(page)).toHaveText(["a", "b", "a", "none", "b"]);
  // A click beside the nodes takes the ring away
  await page.mouse.down();
  await page.mouse.up();
  await expect(told(page)).toHaveText(["a", "b", "a", "none", "b", "none"]);
  expect(errors).toEqual([]);
});

test("a node that is pointed at from outside looks so and is not told", async ({
  page,
}) => {
  const { errors, home, to, looks } = await open(page);
  await press(page, "Point at c");
  await expect.poll(looks).toEqual(["c"]);
  await to(home.c);
  await expect(told(page)).toHaveText(["c"]);
  await press(page, "Point at nothing");
  await to(EMPTY);
  await expect.poll(looks).toEqual([]);
  await expect(told(page)).toHaveText(["c", "none"]);
  expect(errors).toEqual([]);
});

test("an application that selects, spotlights and points at what it is told is told each node once", async ({
  page,
}) => {
  const { errors, home, to } = await open(page, "point-all");
  await to(home.a);
  await expect(told(page)).toHaveText(["a"]);
  for (let i = 0; i < 20; i += 1) await settle(page);
  await to(home.c);
  await expect(told(page).last()).toHaveText("c");
  await to(EMPTY);
  for (let i = 0; i < 20; i += 1) await settle(page);
  await expect(told(page)).toHaveText(["a", "c", "none"]);
  expect(errors).toEqual([]);
});

test.describe("by a finger", () => {
  test.use({ hasTouch: true });
  test("a node that is tapped is told of nothing, though it looks so", async ({
    page,
  }) => {
    const { drawing, errors, home, looks } = await open(page);
    await drawing.tap({ position: home.b });
    await expect.poll(looks).toEqual(["b"]);
    await expect(told(page)).toHaveText([]);
    expect(errors).toEqual([]);
  });
});

test("a pen points as the mouse does, and at nothing once the page scrolls by it", async ({
  page,
}) => {
  const { drawing, errors, home, to, looks } = await open(page, "point-shared");
  await penOver(drawing, home.b);
  await expect(told(page)).toHaveText(["b"]);
  await expect.poll(looks).toEqual(["b"]);
  await penScrolls(drawing, home.b);
  await expect(told(page)).toHaveText(["b", "none"]);
  await expect.poll(looks).toEqual([]);
  for (let i = 0; i < 20; i += 1) await settle(page);
  await expect(told(page)).toHaveText(["b", "none"]);
  await to(home.b);
  await expect(told(page)).toHaveText(["b", "none", "b"]);
  expect(errors).toEqual([]);
});

test("a finger that scrolls the page over a node points at nothing, and the node does not look so after it", async ({
  page,
}) => {
  const { drawing, errors, home, looks } = await open(page, "point-shared");
  await finger(drawing, "start", [home.b]);
  await settle(page);
  const moved = { x: home.b.x, y: home.b.y - 12 };
  await finger(drawing, "move", [moved]);
  await finger(drawing, "cancel", [], moved);
  for (let i = 0; i < 20; i += 1) await settle(page);
  expect(await looks()).toEqual([]);
  await expect(told(page)).toHaveText([]);
  expect(errors).toEqual([]);
});
