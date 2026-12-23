// An arrow head stands at a node, and the edges that come in on one trunk have one head: a parent with six children, whose
// lines join before they reach it. The edges are pure red and thin; only in a head is a square of them all red.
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
