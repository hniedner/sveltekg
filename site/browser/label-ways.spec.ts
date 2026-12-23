// The three ways of labels where only real drawing proves them: the ground's corners, the slant of the edge's label, the
// border of a pill, the hovered edge over the other lines, the graph's own pixels and the PNG. What is written where is
// for the unit tests (src/lib/labels-ways.test.ts, src/lib/names-pills.test.ts).
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  contrast,
  decode,
  picture,
  pixels,
  settle,
  spots,
  unlike,
  watch,
  type Rgb,
} from "./page.ts";

const COLOURS = {
  n0: [0, 0, 208],
  n1: [0, 160, 0],
} satisfies Record<string, Rgb>;
const ENDS = ["n0", "n1"] as const;
const WAYS = ["off", "plain", "pills"] as const;

async function open(page: Page, name: string, way = "") {
  const { errors, violations } = watch(page);
  await page.goto(`/?case=labels-ways-${name}${way ? `&labels=${way}` : ""}`);
  const drawing = page.getByRole("img", { name: /^Labels: / });
  await expect(drawing.locator("canvas").first()).toBeAttached();
  await settle(page);
  // Read before the first screenshot, which in WebKit raises a violation of its own
  await expect.poll(violations).toEqual([]);
  const canvas = drawing.locator("canvas.skg-labels");
  return { drawing, canvas, errors, violations };
}

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

// What is on the canvas of the labels, which holds nothing else: the box around it, and in that the pixels as they are
// seen on the white ground of these pages, with how opaque each is
function inkOf(canvas: Locator) {
  return canvas.evaluate((labels: HTMLCanvasElement) => {
    const { width, height } = labels;
    const { data } = labels.getContext("2d")!.getImageData(0, 0, width, height);
    const inked: [number, number][] = [];
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1)
        if (data[(y * width + x) * 4 + 3] > 8) inked.push([x, y]);
    if (inked.length === 0) return null;
    const [left, top] = [0, 1].map((i) => Math.min(...inked.map((p) => p[i])));
    const [right, bottom] = [0, 1].map((i) =>
      Math.max(...inked.map((p) => p[i])),
    );
    const rows = Array.from({ length: bottom - top + 1 }, (_, y) =>
      Array.from({ length: right - left + 1 }, (_, x) => {
        const at = ((top + y) * width + left + x) * 4;
        const alpha = data[at + 3] / 255;
        const [r, g, b] = [0, 1, 2].map(
          (i) => alpha * data[at + i] + (1 - alpha) * 255,
        );
        return { r, g, b, alpha };
      }),
    );
    return { rows, count: inked.length };
  });
}

// The box of what is written: the share of it that is opaque, and how opaque it is one pixel in from its corners
async function groundOf(canvas: Locator) {
  const ink = await inkOf(canvas);
  if (!ink) return { filled: 0, corners: [] as number[] };
  const { rows, count } = ink;
  const [wide, high] = [rows[0].length, rows.length];
  return {
    filled: count / (wide * high),
    corners: [1, high - 2].flatMap((y) =>
      [1, wide - 2].map((x) => rows[y][x].alpha),
    ),
  };
}
const isRound = async (canvas: Locator) => {
  const { filled, corners } = await groundOf(canvas);
  return filled > 0.9 && corners.every((alpha) => alpha < 0.15);
};
const isSquare = async (canvas: Locator) => {
  const { filled, corners } = await groundOf(canvas);
  return filled > 0.9 && corners.every((alpha) => alpha > 0.85);
};

// So many pixels to one that a corner of a few pixels is seen
test.describe("on a screen with four pixels to one", () => {
  test.use({ deviceScaleFactor: 4 });

  test("with pills a name stands on a ground with rounded corners", async ({
    page,
  }) => {
    const { canvas, errors } = await open(page, "one", "pills");
    await expect.poll(() => isRound(canvas)).toBe(true);
    expect(errors).toEqual([]);
  });

  test("the pill of the selected node has a stronger border", async ({
    page,
  }) => {
    const { canvas, errors } = await open(page, "one", "pills");
    // How much of the label's orange is in the left edge, at the middle of its height
    const edge = async () => {
      const ink = await inkOf(canvas);
      if (!ink) return 0;
      const row = ink.rows[Math.floor(ink.rows.length / 2)];
      return row.slice(0, 8).reduce((sum, { b }) => sum + 255 - b, 0);
    };
    await expect.poll(() => isRound(canvas)).toBe(true);
    const before = await edge();
    expect(before).toBeGreaterThan(0);
    await press(page, "Select the first");
    await expect.poll(edge).toBeGreaterThan(1.2 * before);
    expect(errors).toEqual([]);
  });

  for (const way of WAYS)
    test(`with labels ${way} the hovered edge's label is in italics on a ground with square corners`, async ({
      page,
    }) => {
      const { drawing, canvas, errors } = await open(page, "edge", way);
      await expect
        .poll(async () => Object.keys(await spots(drawing, COLOURS, ENDS)))
        .toEqual(ENDS);
      const { n0, n1 } = await spots(drawing, COLOURS, ENDS);
      await drawing.hover({
        position: { x: (n0!.x + n1!.x) / 2, y: n0!.y },
      });
      await expect.poll(() => isSquare(canvas)).toBe(true);
      // How far the upper third of the letters stands right of the lower third, as strokes that lean do
      const slant = async () => {
        const ink = await inkOf(canvas);
        if (!ink) return 0;
        const orange = ink.rows.map((row) =>
          row.flatMap(({ r, g, b }, x) => (r > 200 && g - b > 100 ? [x] : [])),
        );
        const lettered = orange.filter((row) => row.length > 0);
        const third = Math.floor(lettered.length / 3);
        const middle = (of: number[][]) =>
          of.flat().reduce((sum, x) => sum + x, 0) / of.flat().length;
        return (
          middle(lettered.slice(0, third)) - middle(lettered.slice(-third))
        );
      };
      // By the font 2 to 3 pixels; upright letters give half of one at most (measured)
      await expect.poll(slant).toBeGreaterThan(1);
      expect(errors).toEqual([]);
    });
});

for (const way of WAYS)
  test(`with labels ${way} the hovered edge is dark from node to node, over the line that crosses it`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, "cross", way);
    await expect
      .poll(async () => Object.keys(await spots(drawing, COLOURS, ENDS)))
      .toEqual(ENDS);
    const { n0, n1 } = await spots(drawing, COLOURS, ENDS);
    const along = (share: number) => n0!.x + share * (n1!.x - n0!.x);
    // Away from the middle, where the label is; the other edge crosses at a quarter
    const SHARES = [0.08, 0.16, 0.25, 0.34, 0.66, 0.75, 0.84];
    const dark = async () => {
      const shown = await picture(drawing);
      return SHARES.map((share) =>
        [-1, 0, 1].some(
          (dy) =>
            contrast(shown.at(along(share), n0!.y + dy), [255, 255, 255]) >= 7,
        ),
      );
    };
    await expect.poll(dark).toEqual(SHARES.map(() => false));
    await drawing.hover({ position: { x: along(0.66), y: n0!.y } });
    await expect.poll(dark).toEqual(SHARES.map(() => true));
    await drawing.hover({ position: { x: 3, y: 3 } });
    await expect.poll(dark).toEqual(SHARES.map(() => false));
    expect(errors).toEqual([]);
  });

// The graph's own pixels, without the labels over it
async function graphUnder(page: Page, drawing: Locator, canvas: Locator) {
  await canvas.evaluate((labels) => labels.classList.add("props-unseen"));
  await settle(page);
  const shown = await pixels(drawing);
  await canvas.evaluate((labels) => labels.classList.remove("props-unseen"));
  return shown;
}
// How many pixels of the canvas are written on: counted alone, as a poll is to get many looks
const written = (canvas: Locator) =>
  canvas.evaluate((labels: HTMLCanvasElement) => {
    const { width, height } = labels;
    const { data } = labels.getContext("2d")!.getImageData(0, 0, width, height);
    return data.filter((value, i) => i % 4 === 3 && value > 8).length;
  });

test("another way of labels moves no node and no view: the graph's own pixels stay", async ({
  page,
}) => {
  const { drawing, canvas, errors } = await open(page, "tree");
  await expect.poll(() => written(canvas)).toBeGreaterThan(0);
  const graph = await graphUnder(page, drawing, canvas);
  const plain = await written(canvas);
  await press(page, "Labels pills");
  // Grounds are written now
  await expect.poll(() => written(canvas)).toBeGreaterThan(1.3 * plain);
  expect(unlike(await graphUnder(page, drawing, canvas), graph)).toBe(0);
  await press(page, "Labels off");
  await expect.poll(() => written(canvas)).toBe(0);
  expect(unlike(await graphUnder(page, drawing, canvas), graph)).toBe(0);
  await press(page, "Labels plain");
  await expect.poll(() => written(canvas)).toBe(plain);
  expect(unlike(await graphUnder(page, drawing, canvas), graph)).toBe(0);
  expect(errors).toEqual([]);
});

test("a graph that is opened with labels off names the node under the pointer, and no other", async ({
  page,
}) => {
  const { drawing, canvas, errors } = await open(page, "tree", "off");
  await expect
    .poll(async () => Object.keys(await spots(drawing, COLOURS, ["n0"])))
    .toEqual(["n0"]);
  await expect.poll(() => written(canvas)).toBe(0);
  const { n0 } = await spots(drawing, COLOURS, ["n0"]);
  await drawing.hover({ position: n0! });
  await expect.poll(() => written(canvas)).toBeGreaterThan(0);
  await drawing.hover({ position: { x: 3, y: 3 } });
  await expect.poll(() => written(canvas)).toBe(0);
  expect(errors).toEqual([]);
});

const taken = (page: Page) =>
  page.evaluate(async () => {
    const { graph } = window as unknown as {
      graph: { toPng(options: object): Promise<Blob> };
    };
    const blob = await graph.toPng({ scale: 1 });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return btoa(String.fromCharCode(...bytes));
  });

test.describe("on a screen with one pixel to one", () => {
  test.use({ deviceScaleFactor: 1 });

  for (const way of ["off", "pills"] as const)
    test(`with labels ${way} the PNG shows what the drawing shows`, async ({
      page,
    }) => {
      const { drawing, canvas, errors } = await open(page, "tree");
      await press(page, "Select the first");
      await expect.poll(() => written(canvas)).toBeGreaterThan(0);
      const plain = await written(canvas);
      await press(page, `Labels ${way}`);
      // Another picture than with plain: far fewer names, or grounds under them
      await expect
        .poll(async () => {
          const now = await written(canvas);
          return way === "off" ? now < 0.5 * plain : now > 1.3 * plain;
        })
        .toBe(true);
      const png = await decode(page, await taken(page));
      expect(unlike(png, await pixels(drawing))).toBeLessThan(0.01);
      expect(errors).toEqual([]);
    });
});

test("drawing in any way of labels, with an edge hovered and a PNG, breaks no rule of the policy", async ({
  page,
}) => {
  const { drawing, canvas, errors, violations } = await open(page, "edge");
  for (const way of ["pills", "off", "plain"]) {
    await press(page, `Labels ${way}`);
    await press(page, "Select the first");
    await drawing.hover();
    await settle(page);
    await taken(page);
  }
  await expect(canvas).toHaveCount(1);
  await expect.poll(violations).toEqual([]);
  expect(errors).toEqual([]);
});
