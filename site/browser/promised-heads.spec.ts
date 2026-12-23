// An arrow head stands at a node, and the edges that come in on one trunk have one head: a parent with six children, whose
// lines join before they reach it. The edges are pure red and thin; only in a head is a square of them all red. And a
// line runs level out of its node before it goes over to the other, which is where the names are kept clear of it.
import { expect, test, type Page } from "@playwright/test";
import { pixels, type Pixels } from "./page.ts";
import { drawingOf, openProps } from "./props.ts";

const EDGES = Array.from("bcdefg", (child) => `${child}>a`).join("+");
// The side of a square that no line fills, but a head does
const SOLID = 4;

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
  for (let y = 0; y <= shown.height - side; y += 1)
    for (let x = 0; x <= shown.width - side; x += 1) {
      const square = Array.from({ length: side ** 2 }, (_, i) => i);
      if (square.every((i) => is(x + (i % side), y + Math.floor(i / side))))
        found.push([x, y]);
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
  const shown = await pixels(drawingOf(page));
  const nodes = solid(shown, 3, "blue");
  return blobs(solid(shown, SOLID, "red")).map((blob) =>
    Math.min(
      ...blob.flatMap(([x, y]) =>
        nodes.map(([a, b]) => Math.hypot(a - x, b - y)),
      ),
    ),
  );
}

for (const view of ["wide", "narrow"])
  test(`six edges that come in on one trunk have one head, which stands at the node: ${view} view`, async ({
    page,
  }) => {
    await openProps(page, `layout=hierarchy&edges=${EDGES}&view=${view}`);
    await expect
      .poll(async () => (await heads(page)).map((away) => away <= 8))
      .toEqual([true]);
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
