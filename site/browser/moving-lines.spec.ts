// The lines of a graph whose nodes move, and those on another ground, as the shaders draw them. For the glides the
// page's time stands still once paused.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  contrast,
  drag,
  picture,
  pixels,
  search,
  spots as spotsOf,
  spotsIn,
  watch,
  type Rgb,
} from "./page.ts";

const COLOURS = {
  top: [0, 160, 0],
  left: [208, 0, 0],
  right: [0, 0, 208],
  added: [0, 160, 160],
  alone: [128, 96, 0],
} satisfies Record<string, Rgb>;
type Id = keyof typeof COLOURS;
const FIRST: Id[] = ["top", "left", "right"];
const ALL: Id[] = [...FIRST, "added", "alone"];

// The first picture alone can take five seconds on a loaded machine
const SLOW = { timeout: 15_000 };

const drawingOf = (page: Page) => page.getByRole("img", { name: /^Lines: / });

async function shown(drawing: Locator, ids = FIRST) {
  await expect
    .poll(async () => Object.keys(await spotsOf(drawing, COLOURS, ids)), SLOW)
    .toEqual(ids);
}

// The nodes have strong colours, the lines are grey
const isStrong = (colour: Rgb) =>
  Math.max(...colour) - Math.min(...colour) > 90;

// How far, in pixels, the lines reach beyond the box round the nodes
async function beyond(drawing: Locator) {
  const seen = await picture(drawing);
  const ground = String(seen.at(5, 5));
  const ink = seen.find((colour) => String(colour) !== ground);
  const nodes = seen.find(isStrong);
  return Math.max(
    nodes.left - ink.left,
    nodes.top - ink.top,
    ink.left + ink.width - nodes.left - nodes.width,
    ink.top + ink.height - nodes.top - nodes.height,
  );
}

for (const layout of ["hierarchy", "radial"])
  test(`${layout}: new nodes come with two relations each to their neighbour, and no line leaves the graph during the glide or after it`, async ({
    page,
  }) => {
    const { errors } = watch(page);
    await page.clock.install();
    await page.goto(`/?case=lines-${layout}`);
    const drawing = drawingOf(page);
    await shown(drawing);
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.getByRole("button", { name: "Grow" }).click();
    await expect(drawing).toHaveAccessibleName(/^Lines: 7 nodes/);
    for (const passed of [50, 100, 150, 200, 2000]) {
      await page.clock.runFor(passed);
      await expect.poll(() => beyond(drawing)).toBeLessThan(4);
    }
    await shown(drawing, ALL);
    expect(errors).toEqual([]);
  });

test("the two relations of a new node lead beside each other once it is at its place", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.goto("/?case=lines-hierarchy");
  const drawing = drawingOf(page);
  await shown(drawing);
  await page.getByRole("button", { name: "Grow" }).click();
  await shown(drawing, ALL);
  await atRest(page, () => spotsOf(drawing, COLOURS, ALL));
  const seen = await picture(drawing);
  const { right, alone } = spotsIn(seen, COLOURS, ALL);
  const ground = String(seen.at(5, 5));
  const x = (right!.x + alone!.x) / 2;
  const inked = Array.from({ length: 21 }, (_, i) => i - 10).filter(
    (away) => String(seen.at(x, right!.y + away)) !== ground,
  );
  // One line, or both in one place, is 3 pixels high with its soft edges
  expect(Math.max(...inked) - Math.min(...inked)).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

test("a dark ground in a wide notation comes with a smaller graph: that is drawn, its lines light", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.goto("/?case=lines-ground");
  const drawing = drawingOf(page);
  await shown(drawing);
  await page.getByRole("button", { name: "Dark and smaller" }).click();
  await expect(drawing).toHaveAccessibleName(/^Lines: 3 nodes/);
  await expect
    .poll(async () => {
      const seen = await picture(drawing);
      const { top, left } = spotsIn(seen, COLOURS, FIRST);
      if (!top || !left) return 0;
      const ground = seen.at(5, 5);
      // Down through all between the two nodes, which the line to the one from the other crosses
      const x = (top.x + left.x) / 2;
      const y0 = Math.min(top.y, left.y);
      const high = Math.abs(top.y - left.y) + 20;
      const passed = Array.from({ length: Math.ceil(high) }, (_, i) =>
        contrast(seen.at(x, y0 - 10 + i), ground),
      );
      return Math.max(...passed);
    })
    // On white the same line is #4b5563, which has 2.4 on this ground
    .toBeGreaterThan(5);
  expect(errors).toEqual([]);
});

test("in one column a node is dragged beyond the line that goes round to it: the line still ends at the node", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.goto("/?case=lines-column");
  const drawing = drawingOf(page);
  await shown(drawing);
  const read = () => spotsOf(drawing, COLOURS, FIRST);
  const { top } = await atRest(page, read);
  await drag(page, drawing, { x: -28, y: 0 }, top);
  const moved = (await atRest(page, read)).top!;
  expect(moved.x).toBeLessThan(top!.x - 20);
  const seen = await picture(drawing);
  const ground = String(seen.at(5, 5));
  // Below the node, to the left of it, where the line comes up. It used to stay to the right and end in nothing
  const beside = Array.from({ length: 16 }, (_, i) =>
    String(seen.at(moved.x - 5 - i, moved.y + 30)),
  );
  expect(beside.some((colour) => colour !== ground)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe("at one pixel to a point", () => {
  test.use({ deviceScaleFactor: 1 });

  test("in one column the line that goes round to a node has no gap, at its corners neither", async ({
    page,
  }) => {
    const { errors } = watch(page);
    await page.goto("/?case=lines-column");
    const drawing = drawingOf(page);
    await shown(drawing);
    const { top, right } = await atRest(page, () =>
      spotsOf(drawing, COLOURS, FIRST),
    );
    const seen = await picture(drawing);
    // Between two rows of pixels a thin line is pale on both
    const isInk = (x: number, y: number) => Math.min(...seen.at(x, y)) < 248;
    // The lane is a pixel beside these, or on two of them
    const near = [-1, 0, 1];
    const middle = (top!.y + right!.y) / 2;
    const all = Array.from({ length: Math.round(right!.x) }, (_, x) => x);
    const lane = all.find((x) => x > 4 && isInk(x, middle))!;
    const across = (to: number, y: number) =>
      all
        .filter((x) => x >= lane && x <= to)
        .filter((x) => !near.some((by) => isInk(x, y + by)))
        .map((x) => `${x} at ${y}`);
    const [from, to] = [top!.y, right!.y].map(Math.round);
    const down = Array.from({ length: to - from + 1 }, (_, i) => from + i)
      .filter((y) => !near.some((by) => isInk(lane + by, y)))
      .map((y) => `${lane} at ${y}`);
    const gaps = [
      ...across(top!.x - 10, from),
      ...down,
      ...across(right!.x - 10, to),
    ];
    expect(gaps).toEqual([]);
    expect(errors).toEqual([]);
  });
});

// The label of the line under the pointer is larger than so many pixels
const LABEL = 150;

for (const [what, name] of [
  ["along the ranks", "lines-hierarchy"],
  ["round others, in one column", "lines-column"],
] as const)
  test(`the pointer finds a line that runs ${what} all along its way`, async ({
    page,
  }) => {
    const { errors } = watch(page);
    await page.goto(`/?case=${name}`);
    const drawing = drawingOf(page);
    await shown(drawing);
    const at = await atRest(page, () => spotsOf(drawing, COLOURS, FIRST));
    const before = await pixels(drawing);
    const seen = search(before);
    const ground = String(seen.at(5, 5));
    // From the left on in one column, where only the lane is left of the nodes; else down between two nodes
    const isRound = name === "lines-column";
    const [from, to] = isRound ? [at.top!, at.right!] : [at.left!, at.top!];
    // The middle of the line where it is crossed: soft at its sides, it is darkest there
    const crossed = (share: number) => {
      const [x, y] = [
        Math.round(from.x + share * (to.x - from.x)),
        Math.round(from.y + share * (to.y - from.y)),
      ];
      const all = isRound
        ? Array.from({ length: x - 15 }, (_, i) => ({ x: 4 + i, y }))
        : Array.from({ length: 80 }, (_, i) => ({ x, y: y - 40 + i }));
      const ink = all.filter((one) => String(seen.at(one.x, one.y)) !== ground);
      expect(ink.length, `no line at ${share}`).toBeGreaterThan(0);
      const away = (one: { y: number }) => (isRound ? 0 : Math.abs(one.y - y));
      const nearest = ink.reduce((a, b) => (away(b) < away(a) ? b : a));
      const light = (one: { x: number; y: number }) =>
        Math.max(...seen.at(one.x, one.y));
      return ink
        .filter(
          (one) =>
            Math.abs(one.x - nearest.x) + Math.abs(one.y - nearest.y) < 4,
        )
        .reduce((a, b) => (light(b) < light(a) ? b : a));
    };
    // How many pixels are others than without the pointer
    const changed = async () => {
      const { data } = await pixels(drawing);
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (!data.subarray(i, i + 3).equals(before.data.subarray(i, i + 3)))
          count += 1;
      return count;
    };
    for (const share of [0.3, 0.5, 0.7]) {
      const position = crossed(share);
      await drawing.hover({ position });
      await expect
        .poll(changed, { message: `${share} ${JSON.stringify(position)}` })
        .toBeGreaterThan(LABEL);
      await drawing.hover({ position: { x: 3, y: 3 } });
      await expect.poll(changed).toBe(0);
    }
    expect(errors).toEqual([]);
  });
