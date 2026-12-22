// The layouts as they are drawn: each node of these pages has a colour of its own, and its box is where it stands.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { atRest, like, picture, watch, type Rgb } from "./page.ts";

const COLOURS = {
  child: [208, 0, 0],
  parent: [0, 0, 208],
  top: [0, 160, 0],
  fourth: [208, 0, 208],
  added: [0, 160, 160],
  lone: [128, 96, 64],
} satisfies Record<string, Rgb>;

type Id = keyof typeof COLOURS;
type Spot = { x: number; y: number };

const FIRST: Id[] = ["child", "parent", "top", "fourth"];

// The middle of each node's box in the drawing's pixels; a node that is not in view has none
async function spots(drawing: Locator, ids: Id[]) {
  const shown = await picture(drawing);
  const found: Partial<Record<Id, Spot>> = {};
  for (const id of ids) {
    const box = shown.find(like(COLOURS[id]));
    if (box.count > 0)
      found[id] = {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
      };
  }
  return found;
}

// Where each node stands from the first, which a pan or a fit leaves and another arrangement changes
const shape = (found: Partial<Record<Id, Spot>>) =>
  FIRST.map((id) => [
    Math.round((found[id]!.x - found.child!.x) / 10),
    Math.round((found[id]!.y - found.child!.y) / 10),
  ]);

async function open(page: Page, query: string, ids: Id[]) {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Layouts: / });
  await expect
    .poll(async () => Object.keys(await spots(drawing, ids)))
    .toEqual(ids);
  return { drawing, errors, home: await spots(drawing, ids) };
}

async function drag(page: Page, drawing: Locator, x: number, y: number) {
  const box = (await drawing.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 20 + x, box.y + 20 + y, { steps: 10 });
  await page.mouse.up();
}

// Twice across most of the width: every node leaves the view
async function panAway(page: Page, drawing: Locator, ids: Id[]) {
  const { width } = (await drawing.boundingBox())!;
  await drag(page, drawing, width - 40, 0);
  await drag(page, drawing, width - 40, 0);
  await expect.poll(() => spots(drawing, ids)).toEqual({});
}

// Above, with less aside than up
const above = (upper?: Spot, lower?: Spot) =>
  !!upper && !!lower && lower.y - upper.y > 30 + Math.abs(lower.x - upper.x);

test("a hierarchy draws the parent above its child", async ({ page }) => {
  const ids: Id[] = ["child", "parent"];
  const { drawing, errors } = await open(page, "layout-hierarchy", ids);
  await expect
    .poll(async () => {
      const { child, parent } = await spots(drawing, ids);
      return above(parent, child);
    })
    .toBe(true);
  expect(errors).toEqual([]);
});

test("another layout moves the nodes and shows the graph whole", async ({
  page,
}) => {
  const ids: Id[] = ["child", "parent", "top"];
  const { drawing, errors } = await open(page, "layout-switch", ids);
  await panAway(page, drawing, ids);
  await page.getByRole("button", { name: "Switch to the hierarchy" }).click();
  await expect
    .poll(async () => {
      const { child, parent, top } = await spots(drawing, ids);
      return above(parent, child) && above(top, parent);
    })
    .toBe(true);
  expect(errors).toEqual([]);
});

test("an added node leaves the others and the view where they are", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "layout-grow", FIRST);
  // Out, so that there is room around the graph for what is added
  await drawing.hover();
  await page.mouse.wheel(0, 100);
  const moved = await atRest(page, () => spots(drawing, FIRST));
  expect(moved).not.toEqual(home);
  await page.getByRole("button", { name: "Add a node" }).click();
  await expect
    .poll(async () => {
      const { added, ...rest } = await spots(drawing, [...FIRST, "added"]);
      return { added: !!added, rest };
    })
    .toEqual({ added: true, rest: moved });
  expect(errors).toEqual([]);
});

test("fit() shows the graph whole again, and relayout() arranges it anew", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "layout-grow", FIRST);
  await panAway(page, drawing, FIRST);
  await page.getByRole("button", { name: "Show it whole" }).click();
  await expect.poll(() => spots(drawing, FIRST)).toEqual(home);

  await page.getByRole("button", { name: "Add a node" }).click();
  await expect(drawing).toHaveAccessibleName(/^Layouts: 6 nodes/);
  await page.getByRole("button", { name: "Lay out again" }).click();
  await page.getByRole("button", { name: "Show it whole" }).click();
  // A grid of six is not the grid of four with two added to it
  await expect
    .poll(async () => {
      const found = await spots(drawing, FIRST);
      if (Object.keys(found).length < FIRST.length) return "not all in view";
      return String(shape(found)) === String(shape(home))
        ? "as before"
        : "anew";
    })
    .toBe("anew");
  expect(errors).toEqual([]);
});

test("fit() in the same step as a change of the data shows the new nodes too", async ({
  page,
}) => {
  const { drawing } = await open(page, "layout-grow", FIRST);
  await page.getByRole("button", { name: "Add and fit" }).click();
  const all: Id[] = [...FIRST, "added", "lone"];
  await expect
    .poll(async () => Object.keys(await spots(drawing, all)))
    .toEqual(all);
});

test("what is asked for while the drawing is taken away is there when it comes back", async ({
  page,
}) => {
  const { drawing } = await open(page, "layout-grow", FIRST);
  const extension = await drawing
    .locator("canvas")
    .first()
    .evaluateHandle((canvas: HTMLCanvasElement) =>
      canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!,
    );
  await extension.evaluate((it) => it.loseContext());
  await expect(page.getByText(/^The browser has stopped/)).toBeVisible();
  await page.getByRole("button", { name: "Add and fit" }).click();
  await extension.evaluate((it) => it.restoreContext());
  const all: Id[] = [...FIRST, "added", "lone"];
  await expect
    .poll(async () => Object.keys(await spots(drawing, all)))
    .toEqual(all);
});
