// Lines that are chosen, pointed at and clicked, with real pixels and a real pointer. All that needs neither:
// src/lib/edge-*.test.ts
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { hearNames, linesOf } from "./names-written.ts";
import {
  like,
  picture,
  settle,
  spots as spotsOf,
  watch,
  type Rgb,
  type Spot,
} from "./page.ts";
import { finger } from "./touch.ts";

const COLOURS = {
  a: [208, 0, 0],
  b: [0, 0, 208],
  c: [0, 160, 0],
  d: [208, 0, 208],
} satisfies Record<string, Rgb>;
type Id = keyof typeof COLOURS;
const ALL = Object.keys(COLOURS) as Id[];
const AT_REST: Rgb = [153, 153, 153];
const CHOSEN: Rgb = [217, 119, 6];
const HOVERED: Rgb = [17, 24, 39];

const between = (from: Spot, to: Spot, share = 0.5): Spot => ({
  x: from.x + (to.x - from.x) * share,
  y: from.y + (to.y - from.y) * share,
});

async function open(page: Page, more = "") {
  const { errors } = watch(page);
  await page.addInitScript(hearNames);
  await page.goto(`/?case=chosen${more}`);
  const drawing = page.getByRole("img", { name: /^Chosen: / });
  const spots = () => spotsOf(drawing, COLOURS, ALL);
  await expect.poll(async () => Object.keys(await spots())).toEqual(ALL);
  const home = (await spots()) as Record<Id, Spot>;
  const box = (await drawing.boundingBox())!;
  const inPage = ({ x, y }: Spot) => ({ x: box.x + x, y: box.y + y });
  /** The mouse goes there in the drawing */
  const to = (spot: Spot) => {
    const { x, y } = inPage(spot);
    return page.mouse.move(x, y);
  };
  const click = async (spot: Spot) => {
    await to(spot);
    // The drawing finds what is under the pointer with a picture
    await settle(page);
    await page.mouse.down();
    await page.mouse.up();
  };
  /** How many pixels of a colour are across a line that runs from left to right, at this spot */
  const across = async (spot: Spot, colour: Rgb) => {
    const shown = await picture(drawing);
    return Array.from({ length: 13 }, (_, i) =>
      shown.at(spot.x, spot.y - 6 + i),
    ).filter(like(colour)).length;
  };
  const cursor = (spot: Spot) =>
    page.evaluate(({ x, y }) => {
      const under = document.elementFromPoint(x, y)!;
      return getComputedStyle(under).cursor;
    }, inPage(spot));
  const { a, b, c, d } = home;
  return {
    ...{ drawing, errors, home, to, click, across, cursor },
    // Away from the middle, where a name stands
    binds: between(a, b, 0.25),
    drives: between(c, d, 0.25),
    empty: between(between(a, b), between(c, d)),
  };
}

const list = (page: Page, name: string) =>
  page.getByRole("list", { name }).getByRole("listitem");
// Each line has marks around it that keep the direction of its letters
const namesOf = async (page: Page) =>
  (await linesOf(page)).map((line) => line.replace(/[\u2068\u2069]/g, ""));
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test("a chosen line looks other than it did and has its name", async ({
  page,
}) => {
  const { errors, binds, drives, across } = await open(page);
  await expect.poll(() => across(binds, AT_REST)).toBeGreaterThan(2);
  await expect.poll(() => namesOf(page)).not.toContain("binds");
  await button(page, "Choose binds").click();
  await expect.poll(() => across(binds, CHOSEN)).toBeGreaterThan(2);
  await expect.poll(() => namesOf(page)).toContain("binds");
  await expect.poll(() => across(drives, AT_REST)).toBeGreaterThan(2);
  await button(page, "Choose nothing").click();
  await expect.poll(() => across(binds, CHOSEN)).toBe(0);
  await expect.poll(() => namesOf(page)).not.toContain("binds");
  expect(errors).toEqual([]);
});

test("under the strict policy lines are chosen and pointed at without a word of the browser", async ({
  page,
}) => {
  const { errors, violations } = watch(page);
  await page.addInitScript(hearNames);
  await page.goto("/?case=chosen");
  await button(page, "Choose binds").click();
  await button(page, "Point at drives").click();
  await expect.poll(() => namesOf(page)).toContain("drives");
  // Without a picture: to take one the test tool itself adds a style, which WebKit refuses
  await expect.poll(violations).toEqual([]);
  expect(errors).toEqual([]);
});

test("the mouse on a line is told once, and none once after it has left; a line that is pointed at from outside is told to nobody", async ({
  page,
}) => {
  const { errors, home, to, binds, drives, empty, across, cursor } =
    await open(page);
  await to(binds);
  await expect(list(page, "Lines pointed at")).toHaveText(["binds"]);
  await expect.poll(() => cursor(binds)).toBe("pointer");
  // Along the same line
  await to(between(home.a, home.b, 0.3));
  await settle(page);
  await to(empty);
  await expect(list(page, "Lines pointed at")).toHaveText(["binds", "none"]);
  await button(page, "Point at drives").click();
  await expect.poll(() => across(drives, HOVERED)).toBeGreaterThan(2);
  await expect.poll(() => namesOf(page)).toContain("drives");
  await expect(list(page, "Lines pointed at")).toHaveText(["binds", "none"]);
  expect(errors).toEqual([]);
});

test("a click on a line hands out its row, and a click beside the lines does not", async ({
  page,
}) => {
  const { errors, click, binds, empty } = await open(page);
  await click(binds);
  await expect(list(page, "Clicks")).toHaveText(["binds"]);
  await click(empty);
  await expect(list(page, "Clicks")).toHaveText(["binds", "background"]);
  expect(errors).toEqual([]);
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true });

  test("a tap a little beside a line chooses it, and one further away is on the background, as is the mouse's click there", async ({
    page,
  }) => {
    const { drawing, errors, home, click, binds } = await open(page);
    const tap = async (far: number) => {
      const spot = { x: binds.x, y: binds.y + far };
      await finger(drawing, "start", [spot]);
      await finger(drawing, "end", [], spot);
    };
    const all: string[] = [];
    for (const [far, on] of [
      [0, "binds"],
      [25, "background"],
      [10, "binds"],
      [25, "background"],
      [-10, "binds"],
    ] as const) {
      await tap(far);
      all.push(on);
      await expect(list(page, "Clicks")).toHaveText(all);
    }
    await click({ x: binds.x, y: binds.y + 10 });
    await expect(list(page, "Clicks")).toHaveText([...all, "background"]);
    // No two taps on the same were a double one, which zooms
    expect(await spotsOf(drawing, COLOURS, ALL)).toEqual(home);
    expect(errors).toEqual([]);
  });
});

test.describe("with a finger on small nodes", () => {
  test.use({ hasTouch: true });

  test("a tap near a node chooses the node and not its line, and a finger that moves from there moves the view", async ({
    page,
  }) => {
    const { drawing, errors, home } = await open(page, "&size=6");
    const { a, b } = home;
    const all: string[] = [];
    for (const [by, on] of [
      [18, "a"],
      [30, "binds"],
    ] as const) {
      const spot = { x: a.x + by, y: a.y };
      await finger(drawing, "start", [spot]);
      await finger(drawing, "end", [], spot);
      all.push(on);
      await expect(list(page, "Clicks")).toHaveText(all);
    }
    const along = (x: number) => ({ x: a.x + 18 + x, y: a.y });
    await finger(drawing, "start", [along(0)]);
    for (const x of [20, 40, 60]) await finger(drawing, "move", [along(x)]);
    await finger(drawing, "end", [], along(60));
    // The one that is not under the finger goes along
    await expect
      .poll(async () => (await spotsOf(drawing, COLOURS, ALL)).b?.x ?? 0)
      .toBeGreaterThan(b.x + 20);
    const { a: left, b: right } = (await spotsOf(
      drawing,
      COLOURS,
      ALL,
    )) as Record<Id, Spot>;
    expect(Math.abs(right.x - left.x - (b.x - a.x))).toBeLessThan(2);
    await expect(list(page, "Clicks")).toHaveText(all);
    expect(errors).toEqual([]);
  });
});

test("a long press a little beside a line that has no menu asks for that of the background", async ({
  page,
}) => {
  const { drawing, errors, binds } = await open(page);
  const spot = { x: binds.x, y: binds.y + 10 };
  await finger(drawing, "start", [spot]);
  await expect(list(page, "Clicks")).toHaveText(["menu of the background"]);
  await finger(drawing, "end", [], spot);
  await settle(page);
  await expect(list(page, "Clicks")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("quick clicks on two lines are one on each, and the view stays", async ({
  page,
}) => {
  const { drawing, errors, home, click, binds, drives } = await open(page);
  await click(binds);
  await click(drives);
  await expect(list(page, "Clicks")).toHaveText(["binds", "drives"]);
  // Longer than the zoom of a double click lasts
  for (let time = 0; time < 30; time += 1) await settle(page);
  expect(await spotsOf(drawing, COLOURS, ALL)).toEqual(home);
  expect(errors).toEqual([]);
});

test("a node over a line wins, and is then the only one pointed at", async ({
  page,
}) => {
  const { errors, home, to, binds } = await open(page);
  await to(binds);
  await expect(list(page, "Lines pointed at")).toHaveText(["binds"]);
  // Where the line runs into its node
  await to(home.a);
  await expect(list(page, "Nodes pointed at")).toHaveText(["a"]);
  await expect(list(page, "Lines pointed at")).toHaveText(["binds", "none"]);
  expect(errors).toEqual([]);
});

test("two rows that differ in their id alone are two lines, and each is clicked for itself", async ({
  page,
}) => {
  const { drawing, errors, home, click } = await open(page);
  const middle = between(home.a, home.c);
  /** The middle of each line that crosses the row between the two nodes, from left to right */
  const crossing = async () => {
    const shown = await picture(drawing);
    const runs: number[][] = [];
    for (let x = middle.x - 60; x <= middle.x + 60; x += 1) {
      if (!like(AT_REST)(shown.at(x, middle.y))) continue;
      const last = runs.at(-1);
      if (last?.at(-1) === x - 1) last.push(x);
      else runs.push([x]);
    }
    return runs.map((run) => run[Math.floor(run.length / 2)]);
  };
  await expect.poll(async () => (await crossing()).length).toBe(2);
  for (const x of await crossing()) await click({ x, y: middle.y });
  await expect(list(page, "Clicks")).toHaveCount(2);
  await expect
    .poll(async () => (await list(page, "Clicks").allTextContents()).sort())
    .toEqual(["first", "second"]);
  expect(errors).toEqual([]);
});

test("axe finds no violation with the buttons of the edges in the open text", async ({
  page,
}) => {
  await open(page);
  await button(page, "Choose binds").click();
  await page.getByText("Graph as text: 4 nodes, 4 edges").click();
  await expect(button(page, "A, binds, B")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
