// A crowded graph whose drawing becomes smaller and then as large as before, as with its window: what was there is there
// again, without a call of the application's, in the browser's own fonts.
import { expect, test, type Page } from "@playwright/test";
import { RESIZE } from "../../test/resize-graph.ts";
import { wheel } from "./gestures.ts";
import { hearNames, placesOf } from "./names-written.ts";
import { drag, picture, pixels, unlike } from "./page.ts";

type Size = readonly [width: number, height: number];
// As the page begins
const WHOLE: Size = [580, 359];
const LOW: Size = [580, 198];
const NARROW: Size = [320, 359];
// Of the one node that has a colour of its own
const FOUND = [208, 0, 208] as const;
// Longer than a size takes to be at rest, and than a view takes to glide
const REST = 700;

const drawing = (page: Page) => page.getByRole("img", { name: /^Resize: / });

// Until no name has come, gone or moved for a while
async function settled(page: Page) {
  let [last, since] = ["", Date.now()];
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await placesOf(page));
        if (now !== last) [last, since] = [now, Date.now()];
        return Date.now() - since;
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThan(REST);
}

async function visit(page: Page, query: string) {
  await page.addInitScript(hearNames);
  await page.goto(`/?case=resize-${query}`);
  await expect(drawing(page)).toHaveAttribute("aria-busy", "false", {
    timeout: 15_000,
  });
  await settled(page);
}

// The page's policy allows no style of the test's own but by script
async function size(page: Page, [width, height]: Size) {
  await page.evaluate(
    ([width, height]) => {
      const { style } = document.querySelector<HTMLElement>("main")!;
      style.setProperty("width", `${width}px`);
      style.setProperty("--skg-height", `${height}px`);
    },
    [width, height],
  );
  await expect
    .poll(async () => {
      const box = (await drawing(page).boundingBox())!;
      return [Math.round(box.width), Math.round(box.height)];
    })
    // Its border is within the width that the page gives it
    .toEqual([width - 2, height]);
}

// Those that have a name in the drawing, by the number each begins with, also where it is cut or on several lines
const named = async (page: Page) =>
  Object.keys(await placesOf(page)).flatMap((line) => {
    const number = /^\W*(\d+) /.exec(line)?.[1];
    return number === undefined ? [] : [Number(number)];
  });

const lostOf = async (page: Page, before: readonly number[]) => {
  const now = new Set(await named(page));
  return before.filter((number) => !now.has(number));
};

async function smallAndBack(page: Page, small: Size) {
  const before = await named(page);
  await size(page, small);
  await settled(page);
  // The case is one in which the small drawing has no room for all of them
  await expect
    .poll(async () => (await lostOf(page, before)).length)
    .toBeGreaterThan(0);
  await size(page, WHOLE);
  await settled(page);
  return before;
}

const CASES = (["radial", "hierarchy", "force"] as const).flatMap((layout) =>
  (["plain", "pills"] as const).flatMap((labels) =>
    (
      [
        ["lower", LOW],
        ["narrower", NARROW],
      ] as const
    ).map(([how, small]) => [layout, labels, how, small] as const),
  ),
);

for (const [layout, labels, how, small] of CASES)
  test(`${layout}, ${labels}: after a ${how} drawing and back every name is there again`, async ({
    page,
  }) => {
    await visit(page, `${layout}-${labels}`);
    const before = await smallAndBack(page, small);
    await expect.poll(() => lostOf(page, before)).toEqual([]);
  });

test("a divider makes the drawing low step by step and back: every name is there again", async ({
  page,
}) => {
  await visit(page, "radial-plain");
  const before = await named(page);
  const steps = async (from: number, to: number) => {
    for (let step = 1; step <= 8; step += 1)
      await size(page, [WHOLE[0], Math.round(from + ((to - from) * step) / 8)]);
    await settled(page);
  };
  await steps(WHOLE[1], LOW[1]);
  await steps(LOW[1], WHOLE[1]);
  await expect.poll(() => lostOf(page, before)).toEqual([]);
});

for (const layout of ["radial", "hierarchy", "force"])
  test(`${layout}: after a drawing a little smaller and back every name is where it was`, async ({
    page,
  }) => {
    await visit(page, `${layout}-plain`);
    const before = await placesOf(page);
    await size(page, [WHOLE[0] - 10, WHOLE[1] - 8]);
    await settled(page);
    await size(page, WHOLE);
    await settled(page);
    await expect.poll(() => placesOf(page)).toEqual(before);
  });

// The drawing without its names: nodes and lines
async function arrangement(page: Page) {
  await page
    .locator("canvas.skg-labels")
    .evaluate((names: HTMLElement) =>
      names.style.setProperty("visibility", "hidden"),
    );
  return pixels(drawing(page));
}

async function grown(page: Page) {
  await visit(page, "radial-plain-grown");
  await page.getByRole("button", { name: "Add the rest" }).click();
  await expect(drawing(page)).toHaveAttribute("aria-busy", "false");
  await settled(page);
}

test("a graph that has grown: after a lower drawing and back every name is there again", async ({
  page,
}) => {
  await grown(page);
  const before = await smallAndBack(page, LOW);
  await expect.poll(() => lostOf(page, before)).toEqual([]);
});

// Where each dot of a node is, as shares of the box around all of them: the same however large the whole is drawn
async function arranged(page: Page) {
  const { at, width, height } = await picture(drawing(page));
  const isNode = (x: number, y: number) => {
    const [r, g, b] = at(x, y);
    return b > 180 && g < 140 && (r < 90 || r > 160);
  };
  const seen = new Set<number>();
  const dots: [number, number][] = [];
  for (let y = 3; y < height - 3; y += 1)
    for (let x = 3; x < width - 3; x += 1) {
      if (seen.has(y * width + x) || !isNode(x, y)) continue;
      const dot = [[x, y]];
      seen.add(y * width + x);
      for (const [px, py] of dot)
        for (const [nx, ny] of [
          [px + 1, py],
          [px - 1, py],
          [px, py + 1],
          [px, py - 1],
        ])
          if (!seen.has(ny * width + nx) && isNode(nx, ny)) {
            seen.add(ny * width + nx);
            dot.push([nx, ny]);
          }
      const mean = (side: number) =>
        dot.reduce((sum, pixel) => sum + pixel[side], 0) / dot.length;
      dots.push([mean(0), mean(1)]);
    }
  const sides = [0, 1].map((side) => dots.map((dot) => dot[side]));
  const [left, top] = sides.map((all) => Math.min(...all));
  const [across, down] = sides.map(
    (all) => Math.max(...all) - Math.min(...all),
  );
  return dots.map(([x, y]) => [(x - left) / across, (y - top) / down]);
}

// How far the furthest dot is from the nearest one of the others, in shares of the box
const apart = (dots: number[][], others: number[][]) =>
  Math.max(
    ...dots.map(([x, y]) =>
      Math.min(...others.map(([u, v]) => Math.hypot(x - u, y - v))),
    ),
  );

test("a graph that has grown: after a lower drawing and back its nodes keep their arrangement", async ({
  page,
}) => {
  await grown(page);
  const before = await arranged(page);
  expect(before).toHaveLength(RESIZE.nodes.length);
  await smallAndBack(page, LOW);
  await expect
    .poll(async () => (await arranged(page)).length)
    .toBe(before.length);
  await expect
    .poll(async () => apart(await arranged(page), before))
    .toBeLessThan(0.02);
});

async function dragFound(page: Page) {
  const found = (await picture(drawing(page))).find(
    (colour) => String(colour) === String(FOUND),
  );
  await drag(
    page,
    drawing(page),
    { x: 50, y: 30 },
    { x: found.left + found.width / 2, y: found.top + found.height / 2 },
  );
  // Off the node, which would else stand out as the one pointed at
  await page.mouse.move(0, 0);
}

for (const [what, move] of [
  ["a node that the user has dragged stays where it was let go", dragFound],
  [
    "a view that the user has zoomed out stays as it is",
    (page: Page) => wheel(page, drawing(page)),
  ],
] as const)
  test(`after a lower drawing and back ${what}`, async ({ page }) => {
    await visit(page, "radial-plain");
    const whole = await arrangement(page);
    await move(page);
    await settled(page);
    const mine = await pixels(drawing(page));
    // The user's move shows
    expect(unlike(mine, whole)).toBeGreaterThan(0.03);
    await size(page, LOW);
    await settled(page);
    await size(page, WHOLE);
    await settled(page);
    await expect
      .poll(async () => unlike(await pixels(drawing(page)), mine))
      .toBeLessThan(0.01);
  });

test("in a view that the user has zoomed out, after a lower drawing and back every name is there again", async ({
  page,
}) => {
  await visit(page, "radial-plain");
  await wheel(page, drawing(page));
  await settled(page);
  const before = await named(page);
  await size(page, LOW);
  await settled(page);
  await size(page, WHOLE);
  await settled(page);
  await expect.poll(() => lostOf(page, before)).toEqual([]);
});

test("what changes while the drawing is low costs no name when it is as high as before", async ({
  page,
}) => {
  await visit(page, "radial-plain");
  const before = await named(page);
  await size(page, LOW);
  await settled(page);
  const other = page.getByRole("button", { name: "Names in the other way" });
  for (let i = 0; i < 2; i += 1) {
    await other.click();
    await settled(page);
  }
  await expect
    .poll(async () => (await lostOf(page, before)).length)
    .toBeGreaterThan(0);
  await size(page, WHOLE);
  await settled(page);
  await expect.poll(() => lostOf(page, before)).toEqual([]);
});

test("in a view that the user has zoomed out, steps that are each a little smaller or larger cost no name", async ({
  page,
}) => {
  await visit(page, "radial-plain");
  await wheel(page, drawing(page));
  await settled(page);
  const before = await named(page);
  // From one to the next less than a quarter, by which alone the names were not chosen anew
  for (const height of [280, 225, 290, WHOLE[1]]) {
    await size(page, [WHOLE[0], height]);
    await settled(page);
  }
  await expect.poll(() => lostOf(page, before)).toEqual([]);
});

test("after fitNodes a drawing that gets a little larger or smaller cuts none of the names asked for", async ({
  page,
}) => {
  await visit(page, "force-plain");
  await page.getByRole("button", { name: "Some of them" }).click();
  await settled(page);
  // Those of the page's button. Each is written from its left end on
  const cut = async () =>
    Object.entries(await placesOf(page)).filter(([line, at]) => {
      const number = Number(/^\W*(\d+) /.exec(line)?.[1] ?? -1);
      return number >= 8 && number < 20 && Number(at.split(",")[0]) < 0;
    });
  for (const other of [
    [610, 380],
    [640, 400],
    [560, 345],
  ] as const) {
    await size(page, other);
    await settled(page);
    await expect.poll(cut).toEqual([]);
  }
});
