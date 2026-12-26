// An arrow head stands at a node, and the edges that come in on one trunk have one head: a parent with six children, whose
// lines join before they reach it. The edges are pure red and thin; only in a head is a square of them all red. And a
// line runs level out of its node before it goes over to the other, which is where the names are kept clear of it.
import { expect, test, type Page } from "@playwright/test";
import { pixels, type Pixels } from "./page.ts";
import { drawingOf, openProps } from "./props.ts";

const EDGES = Array.from("bcdefg", (child) => `${child}>a`).join("+");
// Four pixels of the screen to one of the page: at one, a head is as large as the place where its lines join, or not, by
// how the machine rounds
const FINE = 4;
// The side of a square that a head has room for (16 of the screen's pixels), and a joint of lines has not (10)
const SOLID = 13;

const pixelIs = ({ width, data }: Pixels, x: number, y: number) => {
  const i = (y * width + x) * 4;
  return { r: data[i], g: data[i + 1], b: data[i + 2] };
};

/** The places that are red, or blue, all over a square of `side` pixels */
function solid(shown: Pixels, side: number, colour: "red" | "blue") {
  const is = (x: number, y: number) => {
    const { r, g, b } = pixelIs(shown, x, y);
    return colour === "red"
      ? r > 200 && g < 80 && b < 80
      : b > 200 && r < 80 && g < 80;
  };
  const found: [number, number][] = [];
  // How far the colour reaches back from each pixel, as a square
  let above = new Array<number>(shown.width + 1).fill(0);
  for (let y = 0; y < shown.height; y += 1) {
    const row = new Array<number>(shown.width + 1).fill(0);
    for (let x = 0; x < shown.width; x += 1) {
      if (!is(x, y)) continue;
      row[x + 1] = 1 + Math.min(row[x], above[x], above[x + 1]);
      if (row[x + 1] >= side) found.push([x - side + 1, y - side + 1]);
    }
    above = row;
  }
  return found;
}

// The places as blobs: those a few pixels apart are one
function blobs(places: readonly [number, number][]) {
  const all: [number, number][][] = [];
  for (const [x, y] of places) {
    const isNear = (blob: [number, number][]) =>
      blob.some(([a, b]) => Math.abs(a - x) <= 3 && Math.abs(b - y) <= 3);
    const near = all.filter(isNear);
    const rest = all.filter((blob) => !isNear(blob));
    all.splice(0, all.length, ...rest, [...near.flat(), [x, y]]);
  }
  return all;
}

// How many heads there are, and how far each is from the nearest node, in pixels
async function heads(page: Page) {
  const shown = await pixels(drawingOf(page), "device");
  const nodes = solid(shown, 3 * FINE, "blue");
  const away = ([x, y]: [number, number]) =>
    nodes.reduce(
      (least, [a, b]) => Math.min(least, Math.hypot(a - x, b - y)),
      Infinity,
    );
  return blobs(solid(shown, SOLID, "red")).map(
    (blob) => Math.min(...blob.map(away)) / FINE,
  );
}

test.describe("on a fine screen", () => {
  test.use({ deviceScaleFactor: FINE });
  for (const view of ["middle", "narrow"])
    test(`six edges that come in on one trunk have one head, which stands at the node: ${view} view`, async ({
      page,
    }) => {
      await openProps(page, `layout=hierarchy&edges=${EDGES}&view=${view}`);
      await expect
        .poll(async () => (await heads(page)).map((away) => away <= 8), {
          // A fine picture takes a browser long
          timeout: 20_000,
        })
        .toEqual([true]);
    });
});

// The side of the largest square that is all over red, or blue
function largest(shown: Pixels, colour: "red" | "blue") {
  let side = 1;
  while (solid(shown, side + 1, colour).length > 0) side += 1;
  return side;
}

test.describe("on a fine screen with many nodes", () => {
  test.use({ deviceScaleFactor: FINE });
  test("where nodes are drawn as dots the heads of arrows are no larger than those", async ({
    page,
  }) => {
    await openProps(
      page,
      "layout=hierarchy&shape=twoParents&size=99&view=narrow",
    );
    await expect(async () => {
      const shown = await pixels(drawingOf(page), "device");
      const [head, dot] = [largest(shown, "red"), largest(shown, "blue")];
      expect(head).toBeGreaterThan(FINE);
      // But for how the machine rounds
      expect(head).toBeLessThanOrEqual(dot + 1);
    }).toPass({ timeout: 20_000 });
  });
});

test("with room for them the heads of edges are four times as wide as their lines", async ({
  page,
}) => {
  await openProps(page, "layout=hierarchy&edges=b>a&view=wide&width=4");
  await expect(async () => {
    const shown = await pixels(drawingOf(page), "device");
    const [head, dot] = [largest(shown, "red"), largest(shown, "blue")];
    // A dot is 20 pixels wide and a square in it 14; a head is 16 wide and 20 long, and one of half the width has room for 4
    expect(dot).toBeGreaterThanOrEqual(12);
    expect(head).toBeGreaterThanOrEqual(7);
  }).toPass({ timeout: 20_000 });
});

test("under a wide line the head is two and a half times as wide as that, also where its node is less wide", async ({
  page,
}) => {
  await openProps(page, "layout=hierarchy&edges=b>a&view=wide&width=14");
  await expect(async () => {
    const shown = await pixels(drawingOf(page), "device");
    // In the direction of the line, which lies: how much of each column is red
    const wide = Array.from({ length: shown.width }, (_, x) => {
      const reds = Array.from({ length: shown.height }, (_, y) =>
        pixelIs(shown, x, y),
      ).filter(({ r, g, b }) => r > 200 && g < 80 && b < 80);
      return reds.length;
    });
    // Desktop Safari has two of the screen's pixels to one of the page
    const most =
      Math.max(...wide) / (await page.evaluate(() => devicePixelRatio));
    expect(most).toBeGreaterThan(2.2 * 14);
    expect(most).toBeLessThanOrEqual(2.5 * 14 + 1);
  }).toPass({ timeout: 10_000 });
});

// The middle of each dot
function dots(shown: Pixels) {
  return blobs(solid(shown, 3, "blue")).map((blob) => ({
    x: blob.reduce((sum, [x]) => sum + x + 1, 0) / blob.length,
    y: blob.reduce((sum, [, y]) => sum + y + 1, 0) / blob.length,
  }));
}

// Of the children, which stand in a column beside their one parent: those whose line is not level with them a quarter
// of the way to it
async function bentAtOnce(page: Page) {
  const shown = await pixels(drawingOf(page));
  const all = dots(shown).sort((a, b) => a.x - b.x);
  const parent = all.length === 10 ? [all[0], all[9]] : [];
  const [one] = parent.filter((end) =>
    all.every((other) => other === end || Math.abs(other.x - end.x) > 20),
  );
  if (!one) return ["no parent beside a column of nine"];
  return all
    .filter((child) => child !== one)
    .filter((child) => {
      const x = Math.round(child.x + (one.x - child.x) / 4);
      return ![-2, -1, 0, 1, 2].some((off) => {
        const { r, g } = pixelIs(shown, x, Math.round(child.y) + off);
        return r > 200 && g < 150;
      });
    })
    .map(({ y }) => Math.round(y));
}

test("the lines of a hierarchy run level out of each child before they go over to the parent", async ({
  page,
}) => {
  const nine = Array.from("bcdefghij", (child) => `${child}>a`).join("+");
  await openProps(page, `layout=hierarchy&edges=${nine}&view=wide`);
  await expect.poll(() => bentAtOnce(page)).toEqual([]);
});
