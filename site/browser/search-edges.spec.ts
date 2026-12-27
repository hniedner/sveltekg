// What of the search over edges only a browser can show: presses where the pointer is, what is in sight, colours and the
// direction of reading. What it finds and how it behaves is src/lib/search-edges.test.ts and search-more.test.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { pixels, watch } from "./page.ts";

test.use({ viewport: { width: 360, height: 640 }, hasTouch: true });

async function open(page: Page, query = "search-edges") {
  const { errors, violations } = watch(page);
  await page.goto(`/?case=${query}`);
  const field = page.getByRole("combobox");
  await expect(field).toBeVisible();
  const options = page.getByRole("option");
  const events = page
    .getByRole("list", { name: "Events" })
    .getByRole("listitem");
  const group = (name: string) => page.getByRole("group", { name });
  const more = (name: string) =>
    group(name).getByRole("option", { name: /^Show \d+ more$/ });
  return { field, options, events, group, more, errors, violations };
}

test("with ten matches and more of each kind, a heading and an edge are in sight without scrolling", async ({
  page,
}) => {
  const { field, group } = await open(page);
  await field.fill("vessel");
  const list = page.getByRole("listbox");
  await expect(list.getByText("Edges", { exact: true })).toBeInViewport({
    ratio: 0.99,
  });
  await expect(group("Edges").getByRole("option").first()).toBeInViewport({
    ratio: 0.99,
  });
});

test("a double click on Show more shows more and chooses nothing", async ({
  page,
}) => {
  const { field, options, events, group, more, errors } = await open(page);
  await field.fill("vessel");
  await expect(more("Nodes")).toBeVisible();
  await more("Nodes").dblclick();
  await expect(group("Nodes").getByRole("option")).toHaveCount(12);
  await expect(options).not.toHaveCount(0);
  await expect(events).toHaveCount(0);
  await expect(field).toBeFocused();
  expect(errors).toEqual([]);
});

test("a marked match that the data put elsewhere in the list is in sight there, and the page stays where it is", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 300 });
  const { field, group, more, events } = await open(page);
  await field.fill("vessel");
  await more("Nodes").click();
  const nodes = group("Nodes").getByRole("option");
  await expect(nodes).toHaveCount(12);
  for (let i = 0; i < 6; i++) await field.press("ArrowDown");
  const marked = page.getByRole("option", { selected: true });
  await expect(marked).toHaveText("Vessel 12");
  const top = await page.evaluate(() => window.scrollY);
  for (const place of [0, 11]) {
    await field.press("F2");
    await expect(nodes.nth(place)).toHaveText("Vessel 12");
    await expect(marked).toHaveText("Vessel 12");
    await expect(marked).toBeInViewport({ ratio: 0.9 });
  }
  expect(await page.evaluate(() => window.scrollY)).toBe(top);
  await field.press("Enter");
  await expect(events).toHaveText(["chose v12"]);
});

test("where still more remain, the first new match stands where Show more was", async ({
  page,
}) => {
  const { field, group, more } = await open(page, "search-edges-many");
  await field.fill("vessel");
  const nodes = group("Nodes").getByRole("option");
  const marked = page.getByRole("option", { selected: true });
  const count = await nodes.count();
  for (let i = 0; i < count; i++) await field.press("ArrowDown");
  await expect(marked).toHaveText(/^Show \d+ more$/);
  const before = (await marked.boundingBox())!;
  await field.press("Enter");
  await expect(nodes.nth(count - 1)).toHaveAttribute("aria-selected", "true");
  await expect(more("Nodes")).toHaveCount(1);
  expect((await marked.boundingBox())!.y).toBeCloseTo(before.y, 0);
});

test("a finger's tap on Show more shows more, and the first new match is active and in sight", async ({
  page,
}) => {
  const { field, group, more, events } = await open(page);
  await field.fill("vessel");
  await expect(more("Edges")).toBeVisible();
  await more("Edges").tap();
  const edges = group("Edges").getByRole("option");
  await expect(edges).toHaveCount(12);
  await expect(edges.nth(5)).toHaveAttribute("aria-selected", "true");
  await expect(edges.nth(5)).toBeInViewport({ ratio: 0.99 });
  await expect(events).toHaveCount(0);
  await expect(field).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`in the ${colorScheme} colour scheme axe finds no violation in the open list of nodes and edges`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const { field, group, errors, violations } = await open(page);
    await field.fill("vessel");
    await field.press("ArrowUp");
    await expect(group("Edges").getByRole("option").last()).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect.poll(violations).toEqual([]);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
    expect(errors).toEqual([]);
  });

  test(`with forced colours in the ${colorScheme} scheme, an active edge and an active Show more are told from the others`, async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active", colorScheme });
    const { field, group } = await open(page);
    await field.fill("vessel");
    const edges = group("Edges").getByRole("option");
    await expect(edges).toHaveCount(6);
    // From the end: the last is Show more, the one before it an edge
    for (const [option, presses] of [
      [edges.nth(5), 1],
      [edges.nth(4), 2],
    ] as const) {
      await field.fill("vessel");
      const look = async () => (await option.screenshot()).toString("base64");
      await option.scrollIntoViewIfNeeded();
      const plain = await look();
      for (let press = 0; press < presses; press += 1)
        await field.press("ArrowUp");
      await expect(option).toHaveAttribute("aria-selected", "true");
      await expect.poll(look).not.toBe(plain);
    }
  });
}

// Of the ink between two parts of a line, on which side it is tallest: that is where an arrow has its head
async function headBetween(option: Locator, one: Locator, other: Locator) {
  const row = (await option.boundingBox())!;
  const [a, b] = [(await one.boundingBox())!, (await other.boundingBox())!];
  const [left, right] = a.x < b.x ? [a, b] : [b, a];
  const shown = await pixels(option);
  // A pixel in from each: the edge of a letter can reach beyond its box
  const from = Math.ceil(left.x + left.width - row.x) + 1;
  const to = Math.floor(right.x - row.x) - 1;
  const ground = [shown.data[0], shown.data[1], shown.data[2]];
  const heights: number[] = [];
  for (let x = from; x < to; x += 1) {
    let count = 0;
    for (let y = 0; y < shown.height; y += 1) {
      const at = (y * shown.width + x) * 4;
      if (ground.some((value, i) => Math.abs(shown.data[at + i] - value) > 64))
        count += 1;
    }
    heights.push(count);
  }
  const first = heights.findIndex((height) => height > 0);
  const last = heights.findLastIndex((height) => height > 0);
  if (first < 0) return "no arrow";
  const tallest = Math.max(...heights);
  const places = heights.flatMap((height, x) =>
    height === tallest ? [x] : [],
  );
  const mean = places.reduce((sum, x) => sum + x, 0) / places.length;
  return mean > (first + last) / 2 ? "right" : "left";
}

for (const [query, direction, towards] of [
  ["search-edges", "left to right", "right"],
  ["search-edges-rtl", "right to left", "left"],
  [
    "search-edges-within",
    "left to right by CSS, in a page that is read from right to left",
    "right",
  ],
] as const) {
  test(`read from ${direction}, both arrows of an edge point from its source to its target`, async ({
    page,
  }) => {
    const { field, options } = await open(page, query);
    await field.fill("joins");
    await expect(options).toHaveCount(1);
    const part = (name: string) => options.getByText(name, { exact: true });
    const [source, relation, target] = [
      part("Valve"),
      part("joins"),
      part("Heart"),
    ];
    // In the order of reading
    await expect
      .poll(async () => {
        const at = await Promise.all(
          [source, relation, target].map(async (one) => {
            const box = (await one.boundingBox())!;
            return towards === "right" ? box.x : -box.x;
          }),
        );
        return at[0] < at[1] && at[1] < at[2];
      })
      .toBe(true);
    await expect
      .poll(() => headBetween(options, source, relation))
      .toBe(towards);
    await expect
      .poll(() => headBetween(options, relation, target))
      .toBe(towards);
  });
}
