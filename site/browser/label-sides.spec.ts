// On which side of its node a browser draws a label. Which side it is to be, for edges in any direction, is for the unit
// tests (src/lib/labels-sides.test.ts).
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  like,
  picture,
  settle,
  spotsIn,
  watch,
  type Picture,
  type Rgb,
  type Spot,
} from "./page.ts";

async function open(page: Page, query: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /: \d+ nodes/ });
  await expect(drawing.locator("canvas").first()).toBeAttached();
  await expect(drawing).not.toHaveAttribute("aria-busy", "true");
  await settle(page);
  return { drawing, errors };
}

// How many pixels of a kind there are in a box about a node
function count(
  shown: Picture,
  { x, y }: Spot,
  [left, right]: readonly [number, number],
  [top, bottom]: readonly [number, number],
  is: (colour: Rgb) => boolean,
) {
  let found = 0;
  for (let dy = top; dy <= bottom; dy += 1)
    for (let dx = left; dx <= right; dx += 1)
      if (is(shown.at(x + dx, y + dy))) found += 1;
  return found;
}

// The labels' colour on the menu's page, #111827; the nodes there have one bright channel each
const dark = (colour: Rgb) => colour.every((value) => value < 100);
const isEdge = like([153, 153, 153]);

test("the label of a node whose edge leads to the right stands below it, and nothing interrupts the edge", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "menu");
  const look = async () => {
    const shown = await picture(drawing);
    const { a, b } = spotsIn(shown, { a: [208, 0, 0], b: [0, 0, 208] }, [
      "a",
      "b",
    ]);
    if (!a || !b) return "no nodes";
    // The nodes have a radius of 20 px, and the edge is 8 px wide: 5 of its rows, clear of its rims, from the one node
    // to where the tip of its arrow is as narrow as they are
    const along = [24, Math.floor(b.x - a.x) - 32] as const;
    const all = 5 * (along[1] - along[0] + 1);
    return {
      interrupted: all - count(shown, a, along, [-2, 2], isEdge),
      isWrittenBelow: count(shown, a, [-40, 40], [23, 45], dark) > 30,
      isWrittenBeside: count(shown, a, [23, 80], [-12, 12], dark) > 0,
    };
  };
  await expect.poll(look).toEqual({
    interrupted: 0,
    isWrittenBelow: true,
    isWrittenBeside: false,
  });
  expect(errors).toEqual([]);
});

// The labels' colour on the other pages, also where thin strokes mix it with white
const orange = ([r, g, b]: Rgb) => r > 200 && g - b > 40;

test("in a hierarchy whose edges lead up and down the labels stand at the right", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "labels-grow");
  const look = async () => {
    const shown = await picture(drawing);
    const { zero, one } = spotsIn(
      shown,
      { zero: [0, 0, 208], one: [0, 160, 0] },
      ["zero", "one"],
    );
    return [zero, one].map(
      (at) =>
        at && {
          right: count(shown, at, [12, 60], [-9, 9], orange) > 30,
          below: count(shown, at, [-30, 11], [12, 33], orange) > 0,
          above: count(shown, at, [-30, 11], [-33, -12], orange) > 0,
        },
    );
  };
  const atTheRight = { right: true, below: false, above: false };
  await expect.poll(look).toEqual([atTheRight, atTheRight]);
  expect(errors).toEqual([]);
});

// How much is free between the labels and the closest edge of the view. One that is cut has ink right at the edge
async function free(drawing: Locator) {
  const shown = await picture(drawing, 0);
  const { count, left, top, width, height } = shown.find(orange);
  if (count < 100) return -1;
  return Math.min(
    left,
    top,
    shown.width - left - width,
    shown.height - top - height,
  );
}
const inView = (drawing: Locator) =>
  expect.poll(() => free(drawing)).toBeGreaterThanOrEqual(1);
for (const query of ["BT", "TB", "LR", "RL", "force"])
  test(`a graph shown whole has its labels in view, whatever their sides (?case=whole-${query})`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, `whole-${query}`);
    await inView(drawing);
    expect(errors).toEqual([]);
  });

for (const query of ["BT", "LR"])
  test(`so it has where they are longer and larger (?case=whole-${query})`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, `whole-${query}`);
    for (const name of ["Longer labels", "Larger font", "Show it whole"])
      await page.getByRole("button", { name, exact: true }).click();
    await settle(page);
    await inView(drawing);
    expect(errors).toEqual([]);
  });
