// A click on a node whose press has the page push the drawing away from under the pointer, by what it then shows of the
// node: it is the pressed node's all the same.
import { expect, test, type Page } from "@playwright/test";
import { settle, spots, watch, type Rgb, type Spot } from "./page.ts";
import { finger, pen, tabletPen } from "./touch.ts";

test.use({ hasTouch: true });

const COLOURS = {
  a: [208, 0, 0],
  b: [0, 0, 208],
  c: [0, 160, 0],
  d: [208, 0, 208],
  e: [0, 160, 160],
} satisfies Record<string, Rgb>;
type Id = keyof typeof COLOURS;
const ALL = Object.keys(COLOURS) as Id[];

async function open(page: Page, query = "act-moved") {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Interaction: / });
  await expect
    .poll(async () => Object.keys(await spots(drawing, COLOURS, ALL)))
    .toEqual(ALL);
  const home = (await spots(drawing, COLOURS, ALL)) as Record<Id, Spot>;
  const box = (await drawing.boundingBox())!;
  const pushed = async () =>
    Math.round((await drawing.boundingBox())!.y - box.y);
  /** Where that is in the window, wherever the drawing is by now */
  const at = ({ x, y }: Spot) => [box.x + x, box.y + y] as const;
  return { drawing, errors, home, pushed, at };
}

const events = (page: Page) =>
  page.getByRole("list", { name: "Events" }).getByRole("listitem");

for (const [query, id, by] of [
  ["act-moved", "a", 30],
  // Let go over the node of the row above
  ["act-moved-far", "d", 80],
] as const)
  test(`a node whose press pushes the drawing by ${by} px is clicked, and clicked twice`, async ({
    page,
  }) => {
    const { errors, home, pushed, at } = await open(page, query);
    await page.mouse.move(...at(home[id]));
    await page.mouse.down();
    await expect.poll(pushed).toBe(by);
    await page.mouse.up();
    await expect(events(page)).toHaveText([`click ${id}`]);
    await page.mouse.move(at(home[id])[0], at(home[id])[1] + by);
    await page.mouse.down();
    await page.mouse.up();
    await expect(events(page)).toHaveText([
      `click ${id}`,
      `click ${id}`,
      `double click ${id}`,
    ]);
    expect(errors).toEqual([]);
  });

for (const [how, press, lift] of [
  ["a finger", "start", "end"],
  ["a tablet's pen", "start", "end"],
  ["a pen", "down", "up"],
] as const)
  test(`so is one that is pressed by ${how}`, async ({ page }) => {
    const { drawing, errors, home, pushed } = await open(page);
    const act = (kind: string, spot: Spot) => {
      if (how === "a pen") return pen(drawing, kind as "down", spot);
      if (how === "a tablet's pen")
        return tabletPen(drawing, kind as "start", spot);
      return finger(
        drawing,
        kind as "start",
        kind === "start" ? [spot] : [],
        spot,
      );
    };
    await act(press, home.a);
    await expect.poll(pushed).toBe(30);
    await act(lift, { x: home.a.x, y: home.a.y - 30 });
    await expect(events(page)).toHaveText(["click a"]);
    expect(errors).toEqual([]);
  });

test("a finger that is taken for the page after it has pushed the drawing clicks nothing", async ({
  page,
}) => {
  const { drawing, errors, home, pushed } = await open(page);
  await finger(drawing, "start", [home.a]);
  await expect.poll(pushed).toBe(30);
  await finger(drawing, "cancel", [], { x: home.a.x, y: home.a.y - 30 });
  await finger(drawing, "end", [], { x: home.a.x, y: home.a.y - 30 });
  await settle(page);
  await expect(events(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a node that is dragged from there is not clicked", async ({ page }) => {
  const { errors, home, pushed, at } = await open(page);
  const [x, y] = at(home.a);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect.poll(pushed).toBe(30);
  // To where it was pressed in the drawing
  await page.mouse.move(x, y + 30);
  await page.mouse.up();
  await settle(page);
  await expect(events(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a node that goes between press and release is not clicked, nor is what is behind it", async ({
  page,
}) => {
  const { drawing, errors, home, at } = await open(page, "act-moved-gone");
  await page.mouse.move(...at(home.a));
  await page.mouse.down();
  await expect(drawing).toHaveAccessibleName(/4 nodes/);
  await page.mouse.up();
  await settle(page);
  await expect(events(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});
