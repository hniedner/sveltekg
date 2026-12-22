// The styles as they are drawn, read from the drawing's pixels at places known from where the nodes stand: a single
// node in the middle, two nodes left and right of it with their edge through it.
import { expect, test, type Page } from "@playwright/test";
import {
  like,
  picture,
  settle,
  watch,
  type Picture,
  type Rgb,
} from "./page.ts";

const RED: Rgb = [208, 0, 0];
const BLUE: Rgb = [0, 0, 208];
const GREEN: Rgb = [0, 160, 0];
const WHITE: Rgb = [255, 255, 255];

async function open(page: Page, query: string) {
  const watched = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img");
  await expect(drawing.locator("canvas").first()).toBeAttached();
  await settle(page);
  // Read before the first screenshot, which in WebKit raises a violation of its own
  await expect.poll(watched.violations).toEqual([]);
  return { drawing, errors: watched.errors };
}

const near = (value: number, wanted: number, by: number) =>
  Math.abs(value - wanted) <= by;

const within = (value: number, [low, high]: readonly [number, number]) =>
  value >= low && value <= high;

// The node's box, and a point in it by parts of its width and height
function node(shown: Picture) {
  const box = shown.find((colour) => !like(WHITE)(colour));
  const at = (x: number, y: number) =>
    shown.at(box.left + x * (box.width - 1), box.top + y * (box.height - 1));
  return { ...box, at };
}

for (const source of ["graph", "type", "callback"]) {
  test(`a node's colour, shape, size and border from the ${source} are what is drawn`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, `style-node-${source}`);
    await expect
      .poll(async () => {
        const shown = await picture(drawing);
        const { at, top, width, height } = node(shown);
        let border = 0;
        for (let y = top; y < shown.height / 2; y += 1)
          if (like(GREEN)(shown.at(shown.width / 2, y))) border += 1;
        return {
          centre: like(RED)(shown.at(shown.width / 2, shown.height / 2)),
          // 40 px of radius
          sized: near(width, 80, 6) && near(height, 80, 6),
          // A square has its corner where a circle has none
          corner: !like(WHITE)(at(0.08, 0.08)),
          rim: like(GREEN)(at(0.5, 0.05)) && like(GREEN)(at(0.05, 0.5)),
          inside: like(RED)(at(0.5, 0.25)),
          // 10 px
          bordered: near(border, 10, 1.5),
        };
      })
      .toEqual({
        centre: true,
        sized: true,
        corner: true,
        rim: true,
        inside: true,
        bordered: true,
      });
    expect(errors).toEqual([]);
  });

  test(`an edge's colour and width from the ${source} are what is drawn`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, `style-edge-${source}`);
    await expect
      .poll(async () => {
        const shown = await picture(drawing);
        const x = shown.width / 2;
        const middle = shown.height / 2;
        let thick = 0;
        for (let y = middle - 20; y <= middle + 20; y += 1)
          if (like(RED)(shown.at(x, y))) thick += 1;
        return {
          centre: like(RED)(shown.at(x, middle)),
          // 12 px
          wide: near(thick, 12, 2),
        };
      })
      .toEqual({ centre: true, wide: true });
    expect(errors).toEqual([]);
  });
}

// Each shape by what of its box it fills (between two bounds), the box's width to its height (likewise), how many of
// the box's corners it reaches, and whether two points further in on its left side, above and below, are in it
const ROUND = [true, true];
const POINTED = [false, false];
for (const [shape, filled, aspect, corners, left] of [
  ["circle", [0.785, 0.815], [0.92, 1.08], 0, ROUND],
  ["square", [0.97, 1], [0.92, 1.08], 4, ROUND],
  ["rectangle", [0.95, 1], [1.2, 3], 4, ROUND],
  ["octagon", [0.82, 0.85], [0.92, 1.08], 0, ROUND],
  ["diamond", [0.46, 0.55], [0.92, 1.08], 0, POINTED],
  // Pointing up or down: two corners of its base, and only there wide
  ["triangle", [0.45, 0.56], [0.9, 1.25], 2, "one"],
] as const) {
  test(`the shape ${shape} is drawn`, async ({ page }) => {
    const { drawing } = await open(page, `style-shape-${shape}`);
    await expect
      .poll(async () => {
        const picked = await picture(drawing);
        // At least half covered by the node's colour
        const box = picked.find(([r, g]) => r > 150 && g < 128);
        const at = (x: number, y: number) =>
          !like(WHITE)(
            picked.at(
              box.left + x * (box.width - 1),
              box.top + y * (box.height - 1),
            ),
          );
        const sides = [at(0.2, 0.2), at(0.2, 0.8)];
        return {
          filled: within(box.count / (box.width * box.height), filled),
          aspect: within(box.width / box.height, aspect),
          corners: [
            at(0.08, 0.08),
            at(0.92, 0.08),
            at(0.08, 0.92),
            at(0.92, 0.92),
          ].filter(Boolean).length,
          left: sides[0] === sides[1] ? sides : "one",
        };
      })
      .toEqual({ filled: true, aspect: true, corners, left });
  });
}

test("a curved edge leaves the straight line between its nodes", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "style-edge-curved");
  await expect
    .poll(async () => {
      const shown = await picture(drawing);
      return {
        centre: like(RED)(shown.at(shown.width / 2, shown.height / 2)),
        drawn: shown.find(like(RED)).count > 500,
      };
    })
    .toEqual({ centre: false, drawn: true });
  expect(errors).toEqual([]);
});

for (const kind of ["edge-parallel", "edge-parallel-curved"]) {
  test(`two edges between the same nodes are drawn apart: ${kind}`, async ({
    page,
  }) => {
    const { drawing } = await open(page, `style-${kind}`);
    await expect
      .poll(async () => {
        const shown = await picture(drawing);
        // How often the middle column, from top to bottom, enters an edge
        let edges = 0;
        for (let y = 1; y < shown.height; y += 1)
          if (
            like(RED)(shown.at(shown.width / 2, y)) &&
            !like(RED)(shown.at(shown.width / 2, y - 1))
          )
            edges += 1;
        return edges;
      })
      .toBe(2);
  });
}

test("labels are drawn in the graph's label colour", async ({ page }) => {
  const { drawing } = await open(page, "style-label-colour");
  await expect
    .poll(async () => {
      const shown = await picture(drawing);
      // Text is antialiased: any pixel that is clearly reddish
      return shown.find(([r, g, b]) => r > 150 && g < 100 && b < 100).count;
    })
    .toBeGreaterThan(20);
});

const boxOf = async (page: Page, colour: Rgb) => {
  const { left, top, count } = (await picture(page.getByRole("img"))).find(
    like(colour),
  );
  return count > 0 ? { left, top } : "not drawn";
};

for (const [button, colour] of [
  ["Change the graph's style", BLUE],
  ["Change the callback's answer", GREEN],
] as const) {
  test(`${button}: the node has its new colour where it stood after a pan`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, "restyle");
    await expect.poll(() => boxOf(page, RED)).not.toBe("not drawn");
    const home = await boxOf(page, RED);
    const box = (await drawing.boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 170, box.y + 80, { steps: 10 });
    await page.mouse.up();
    // The view glides on after a drag: wait until it rests
    let before = home;
    await expect
      .poll(async () => {
        await settle(page);
        const now = await boxOf(page, RED);
        const rests = JSON.stringify(now) === JSON.stringify(before);
        before = now;
        return rests;
      })
      .toBe(true);
    expect(before).not.toEqual(home);
    await page.getByRole("button", { name: button }).click();
    await expect.poll(() => boxOf(page, colour)).toEqual(before);
    expect(errors).toEqual([]);
  });
}

test("an inline style callback is followed, and not called again when other state changes; the issues it hears stay once", async ({
  page,
}) => {
  const { errors } = await open(page, "restyle");
  const issues = page
    .getByRole("list", { name: "Data issues" })
    .getByRole("listitem");
  const calls = page.getByRole("status", { name: "Style calls" });
  const mark = page.getByRole("button", { name: "Mark the style calls" });
  const count = page.getByRole("button", { name: "Count the style calls" });
  const heard = ["dangling-edge", "duplicate-node", "unusable-style"];
  await expect.poll(() => boxOf(page, RED)).not.toBe("not drawn");
  await expect
    .poll(async () => (await issues.allTextContents()).sort())
    .toEqual(heard);

  await mark.click();
  await page.getByRole("button", { name: "Change something else" }).click();
  await expect(page.getByRole("status", { name: "Elsewhere" })).toHaveText("1");
  await settle(page);
  await count.click();
  await expect(calls).toHaveText("0");

  // The counter counts: a change the callback reads calls it again
  await page
    .getByRole("button", { name: "Change the callback's answer" })
    .click();
  await expect.poll(() => boxOf(page, GREEN)).not.toBe("not drawn");
  await count.click();
  await expect(calls).toHaveText(/^[1-9]/);
  await expect(issues).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("a label the application changes in place is drawn", async ({ page }) => {
  const { drawing } = await open(page, "restyle");
  const inked = async () =>
    (await picture(drawing)).find((colour) => !like(WHITE)(colour)).width;
  await expect.poll(() => boxOf(page, RED)).not.toBe("not drawn");
  const before = await inked();
  await page.getByRole("button", { name: "Change a label in place" }).click();
  await expect.poll(inked).toBeGreaterThan(before + 50);
});
