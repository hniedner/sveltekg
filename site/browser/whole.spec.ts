// A graph as it is when it is shown whole: its outermost labels, the nodes under them, and the edges of the view. What
// room the labels are given, and which of them show, is for the unit tests (src/lib/legible.test.ts,
// src/lib/label-choice.test.ts).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { atRest, like, picture, settle, watch, type Rgb } from "./page.ts";

// By the nodes' order. None looks like another where it mixes with white
const COLOURS: Rgb[] = [
  [0, 0, 208],
  [0, 160, 0],
  [208, 0, 208],
  [0, 160, 160],
  [0, 96, 0],
  [0, 96, 255],
  [0, 96, 96],
  [128, 0, 128],
  [0, 224, 0],
  [112, 112, 0],
  [0, 208, 255],
  [144, 0, 0],
];
// The labels' colour on these pages, also where thin strokes mix it with white
const orange = ([r, g, b]: Rgb) => r > 200 && g - b > 40;

async function open(page: Page, query: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { errors } = watch(page);
  await page.goto(`/?case=whole-${query}`);
  const drawing = page.getByRole("img", { name: /^Whole: / });
  // Longer than usual: on a loaded machine the first picture may take some seconds
  await expect
    .poll(async () => (await picture(drawing, 0)).find(orange).count, {
      timeout: 20_000,
    })
    .toBeGreaterThan(100);
  await expect(drawing).not.toHaveAttribute("aria-busy", "true");
  return { drawing, errors };
}

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

// The nodes in the picture from left to right, each found by its colour. What a label covers of one is missing from it
async function look(drawing: Locator) {
  const shown = await picture(drawing, 0);
  const nodes = COLOURS.map((colour, index) => {
    const { count, left, top, width, height } = shown.find(like(colour));
    return {
      index,
      count,
      left,
      top,
      right: left + width,
      y: top + height / 2,
    };
  }).filter(({ count }) => count > 0);
  return { shown, nodes: nodes.sort((a, b) => a.right - b.right) };
}

const placesOf = async (drawing: Locator) =>
  (await look(drawing)).nodes.map(({ index, left, top }) => [index, left, top]);

// Whether the node furthest to the right has a label, and how far the labels end from the edge of the view
async function atTheEdge(drawing: Locator) {
  const { shown, nodes } = await look(drawing);
  const { right, y } = nodes.at(-1)!;
  let ink = 0;
  for (let dy = -7; dy <= 7; dy += 1)
    for (let x = Math.ceil(right); x < shown.width; x += 1)
      if (orange(shown.at(x, y + dy))) ink += 1;
  const { left, width } = shown.find(orange);
  return { isLabelled: ink > 30, free: shown.width - left - width };
}
// Inside the view and near its edge: a label that had made the graph smaller and then shows no more leaves more free
const endsInside = (drawing: Locator) =>
  expect
    .poll(async () => {
      const { isLabelled, free } = await atTheEdge(drawing);
      return isLabelled && free >= 2 && free <= 40
        ? "as it should"
        : { isLabelled, free };
    })
    .toBe("as it should");

// The nodes a part of which is missing, of those that are not at the edge of the view: all are discs of one size
async function covered(drawing: Locator) {
  const { shown, nodes } = await look(drawing);
  const inside = nodes.filter(
    ({ left, right, top, y }) =>
      left > 1 &&
      right < shown.width - 1 &&
      top > 1 &&
      2 * y - top < shown.height - 1,
  );
  const whole = Math.max(...inside.map(({ count }) => count));
  return inside
    .filter(({ count }) => count < 0.94 * whole)
    .map(({ index, count }) => `n${index}: ${count} of ${whole} pixels`);
}

test.beforeEach(() => test.slow());

for (const query of ["BT", "TB", "LR", "RL", "force", "narrow"]) {
  test(`the first picture has the outermost labels whole (?case=whole-${query})`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, query);
    // All nodes are in view
    await expect
      .poll(async () => (await placesOf(drawing)).length)
      .toBe(/LR|RL/.test(query) ? 10 : 12);
    await endsInside(drawing);
    expect(errors).toEqual([]);
  });
}

// In the other pages none does by where the nodes stand
for (const query of ["force", "narrow"])
  test(`no label covers a node, in the first picture or closer (?case=whole-${query})`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, query);
    await expect.poll(() => covered(drawing)).toEqual([]);
    for (let step = 0; step < 3; step += 1) {
      await press(page, "Closer");
      // Without a glide the next frame has it
      await settle(page);
      await expect.poll(() => covered(drawing)).toEqual([]);
    }
    expect(errors).toEqual([]);
  });

test("a crowd is shown whole in the middle of the view, as large as it can be", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "large");
  // 30 px beside it, less a dot's radius; the grid is as high as it is wide, and the view a little higher
  await expect
    .poll(async () => {
      const { shown, nodes } = await look(drawing);
      const [first, last] = nodes;
      const [left, right] = [first.left, shown.width - last.right];
      const [above, below] = [first.y, shown.height - last.y];
      return [left - 28, right - 28, above - below].every(
        (off) => Math.abs(off) <= 2,
      )
        ? "as it should"
        : { left, right, above, below };
    })
    .toBe("as it should");
  expect(errors).toEqual([]);
});

test("another font, other labels and other styles leave the view where it is, until the graph is shown whole again", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "BT");
  const before = await atRest(page, () => placesOf(drawing));
  const free = async () => (await atTheEdge(drawing)).free;
  await expect.poll(free).toBeGreaterThanOrEqual(2);
  for (const other of ["Longer labels", "Wider edges", "Larger font"]) {
    await press(page, other);
    await settle(page);
    await expect.poll(() => placesOf(drawing)).toEqual(before);
  }
  await press(page, "Show it whole");
  await expect.poll(() => placesOf(drawing)).not.toEqual(before);
  await endsInside(drawing);
  expect(errors).toEqual([]);
});

test("laid out again after a zoom, the graph looks as at first", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "BT");
  await endsInside(drawing);
  const before = await atRest(page, () => placesOf(drawing));
  await press(page, "Closer");
  await expect.poll(() => placesOf(drawing)).not.toEqual(before);
  await press(page, "Lay out again");
  await expect.poll(() => placesOf(drawing)).toEqual(before);
  expect(errors).toEqual([]);
});
