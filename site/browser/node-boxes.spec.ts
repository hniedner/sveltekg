// Nodes that are boxes with their text inside, as they are drawn and met by the pointer, on a page of synthetic data
// (site/src/Boxes.svelte). What needs no pixels: src/lib/node-boxes.test.ts and node-boxes-words.test.ts
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  FILL,
  hearTexts,
  middleOf,
  rectOf,
  textsIn,
  toldSizes,
  written,
  type Name,
  type Rect,
  type Written,
} from "./boxes.ts";
import {
  contrast,
  decode,
  drag,
  like,
  picture,
  pixels,
  search,
  settle,
  unlike,
  watch,
  type Rgb,
} from "./page.ts";

test.use({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  contextOptions: { reducedMotion: "reduce" },
});

// The padding of a box, at its sides and above and below, and the widest one where nothing is said
const [ACROSS, UP, WIDEST] = [14, 9, 180];
const GREY: Rgb = [128, 128, 128];
const SELECTED: Rgb = [217, 119, 6];
const MUTED: Rgb = [229, 231, 235];

interface InPage {
  graph: {
    zoomIn(): void;
    zoomOut(): void;
    fit(): void;
    fitNodes(ids: readonly string[]): void;
    toPng(options: object): Promise<Blob>;
  };
}

async function open(page: Page, scene: string) {
  const watched = watch(page);
  await hearTexts(page);
  await page.goto(`/?case=boxes-${scene}`);
  const drawing = page.getByRole("img", { name: /^Boxes: / });
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  await settle(page);
  return { drawing, ...watched };
}

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const events = (page: Page) =>
  page.getByRole("list", { name: "Events" }).getByRole("listitem");
const act = (page: Page, way: "zoomIn" | "zoomOut" | "fit", times = 1) =>
  page.evaluate(
    ([way, times]) => {
      const { graph } = window as unknown as InPage;
      for (let i = 0; i < times; i += 1) graph[way]();
    },
    [way, times] as const,
  );

const boxOf = (drawing: Locator, name: Name) => rectOf(drawing, FILL[name]);
const widthOf = async (drawing: Locator, name: Name) =>
  (await boxOf(drawing, name)).width;

/** Waits until the box of this colour is there as one: wider than any dot of these pages */
async function box(drawing: Locator, name: Name): Promise<Rect> {
  await expect.poll(() => widthOf(drawing, name)).toBeGreaterThan(40);
  return boxOf(drawing, name);
}

const inside = async (page: Page, drawing: Locator, name: Name) =>
  textsIn(page, await boxOf(drawing, name));
const linesIn = async (page: Page, drawing: Locator, name: Name) =>
  (await inside(page, drawing, name)).map(({ text }) => text);

/** By how many pixels the text of a box of several lines is off its padding, at the worst side */
function offPadding(rect: Rect, lines: readonly Written[]) {
  if (lines.length < 2) return Infinity;
  const left = lines.map(({ x }) => x - rect.left);
  const right = Math.max(...lines.map(({ x, width }) => x + width));
  const pitch = lines[1].y - lines[0].y;
  return Math.max(
    ...left.map((by) => Math.abs(by - ACROSS)),
    Math.abs(rect.left + rect.width - right - ACROSS),
    Math.abs(rect.height - lines.length * pitch - 2 * UP),
  );
}

test("the name stands in the box, left-aligned, 14 px from its sides and 9 px from above and below, and the box is as narrow as its widest line", async ({
  page,
}) => {
  const { drawing, errors, violations } = await open(page, "texts");
  await expect.poll(violations).toEqual([]);
  await expect
    .poll(async () =>
      offPadding(
        await boxOf(drawing, "red"),
        await inside(page, drawing, "red"),
      ),
    )
    .toBeLessThanOrEqual(2);
  await expect
    .poll(async () => (await linesIn(page, drawing, "red")).join(" "))
    .toBe("Carcinoma of the urinary bladder");
  expect(errors).toEqual([]);
});

test("the corners of a box are rounded by 6 px", async ({ page }) => {
  const { drawing } = await open(page, "texts");
  const { left, top, width, height } = await box(drawing, "red");
  const [right, bottom] = [left + width - 1, top + height - 1];
  // At each corner: the outermost pixel, and two further in
  const filled = async (inwards: number) => {
    const shown = await picture(drawing);
    return [
      [left + inwards, top + inwards],
      [right - inwards, top + inwards],
      [left + inwards, bottom - inwards],
      [right - inwards, bottom - inwards],
    ].map(([x, y]) => like(FILL.red)(shown.at(x, y)));
  };
  await expect.poll(() => filled(0)).toEqual([false, false, false, false]);
  await expect.poll(() => filled(2)).toEqual([true, true, true, true]);
});

test("with a maxLines of 3 a long name is broken at white space into 3 lines and cut with an ellipsis, in a box of at most 180 px", async ({
  page,
}) => {
  const { drawing } = await open(page, "texts");
  await box(drawing, "blue");
  await expect
    .poll(async () => (await linesIn(page, drawing, "blue")).length)
    .toBe(3);
  await expect
    .poll(async () => {
      const read = (await linesIn(page, drawing, "blue")).join(" ");
      return (
        read.endsWith("…") &&
        "Adenocarcinoma of the gastric cardia with regional spread to the lymph nodes of the lesser curvature and beyond".startsWith(
          read.slice(0, -1),
        )
      );
    })
    .toBe(true);
  await expect
    .poll(() => widthOf(drawing, "blue"))
    .toBeLessThanOrEqual(WIDEST + 1);
});

test("a word that is wider than the box stands whole on several lines, broken between two of its letters", async ({
  page,
}) => {
  const { drawing } = await open(page, "texts");
  await box(drawing, "green");
  // Each letter is two units of a text: half of one would not match
  await expect
    .poll(async () => {
      const lines = await linesIn(page, drawing, "green");
      const areWhole = lines.every((line) => /^(𝔸)+$/u.test(line));
      return lines.length > 1 && areWhole && lines.join("");
    })
    .toBe("𝔸".repeat(80));
  await expect
    .poll(() => widthOf(drawing, "green"))
    .toBeLessThanOrEqual(WIDEST + 1);
});

test("the note stands on a line of its own under the name, whole, and the box grows beyond its widest for it", async ({
  page,
}) => {
  const { drawing } = await open(page, "texts");
  await box(drawing, "violet");
  await expect
    .poll(() => linesIn(page, drawing, "violet"))
    .toEqual(["Cyst", "a note that is by far longer than the box is wide"]);
  await expect.poll(() => widthOf(drawing, "violet")).toBeGreaterThan(WIDEST);
});

test("the text is black or white, whichever stands out more on the fill, or has the textColor of its box; shape and size do nothing", async ({
  page,
}) => {
  const { drawing } = await open(page, "texts");
  const inks = async (name: Name) => [
    ...new Set((await inside(page, drawing, name)).map(({ fill }) => fill)),
  ];
  await expect.poll(() => inks("red")).toEqual(["#ffffff"]);
  await expect.poll(() => inks("yellow")).toEqual(["#000000"]);
  await expect.poll(() => inks("teal")).toEqual(["#ffff00"]);
  // A triangle of size 60, and the same name as the yellow one
  const sides = async (name: Name) => {
    const { width, height } = await boxOf(drawing, name);
    return [width, height];
  };
  const { width, height } = await box(drawing, "yellow");
  await expect.poll(() => sides("teal")).toEqual([width, height]);
});

const apart = async (drawing: Locator, one: Name, other: Name) =>
  middleOf(await boxOf(drawing, other)).x -
  middleOf(await boxOf(drawing, one)).x;

test("seen whole, a small graph with boxes is at 1:1, and the layout is told each box as large as it is drawn", async ({
  page,
}) => {
  const { drawing } = await open(page, "pair");
  await box(drawing, "red");
  await expect
    .poll(async () => {
      const told = (await toldSizes(page)).red;
      const { width, height } = await boxOf(drawing, "red");
      return Math.max(
        Math.abs(width - told.width),
        Math.abs(height - told.height),
      );
    })
    .toBeLessThanOrEqual(1);
  await expect
    .poll(async () => Math.abs((await apart(drawing, "red", "blue")) - 300))
    .toBeLessThanOrEqual(2);
});

for (const side of ["width", "height"] as const)
  test(`a graph that fills the ${side} of the view it is told of is seen at 1:1`, async ({
    page,
  }) => {
    const { drawing } = await open(page, `fill-${side}`);
    await box(drawing, "red");
    await expect
      .poll(async () => {
        const told = (await toldSizes(page)).red;
        return Math.abs((await widthOf(drawing, "red")) - told.width);
      })
      .toBeLessThanOrEqual(1);
  });

test("on the first view and after fit no box lies under the graph's buttons, and all are in view", async ({
  page,
}) => {
  const { drawing } = await open(page, "corners-under");
  const seen = async () => {
    const [red, blue] = [
      await boxOf(drawing, "red"),
      await boxOf(drawing, "blue"),
    ];
    const around = (await drawing.boundingBox())!;
    const buttons = page.getByRole("group", { name: "View" });
    const { y, height } = (await buttons.boundingBox())!;
    return {
      isThere: red.width > 20 && blue.width > 20,
      isFree: red.top >= y + height - around.y,
      isIn: blue.top + blue.height <= around.height - 20,
    };
  };
  const all = { isThere: true, isFree: true, isIn: true };
  await expect.poll(seen).toEqual(all);
  await act(page, "zoomIn", 2);
  await act(page, "fit");
  await expect.poll(seen).toEqual(all);
});

test("where no box lies under the buttons a graph that fills the view stays at 1:1", async ({
  page,
}) => {
  const { drawing } = await open(page, "corners-beside");
  await box(drawing, "red");
  await expect
    .poll(async () => {
      const { top, width } = await boxOf(drawing, "red");
      const told = (await toldSizes(page)).red;
      return Math.max(Math.abs(width - told.width), Math.abs(top - 30));
    })
    .toBeLessThanOrEqual(1);
});

test("under a built-in layout, boxes that come into a graph that is shown are all in view", async ({
  page,
}) => {
  const { drawing } = await open(page, "grow-builtin");
  await press(page, "Box");
  // Text in white is that of a box. How many of its lines are partly out of the drawing
  const cut = async () => {
    const { width } = (await drawing.boundingBox())!;
    const lines = (await written(page)).filter(
      ({ fill }) => fill === "#ffffff",
    );
    return lines.length === 0
      ? Infinity
      : lines.filter((line) => line.x < 0 || line.x + line.width > width)
          .length;
  };
  await expect.poll(cut).toBeLessThan(Infinity);
  // Until then it may still be on the way from the picture before
  await settle(page);
  await expect.poll(cut).toBe(0);
});

test("zoomed out, boxes, their letters and dots shrink with the distances", async ({
  page,
}) => {
  const { drawing } = await open(page, "pair");
  await box(drawing, "red");
  const sizes = async () => {
    const distance = await apart(drawing, "red", "blue");
    const lines = await inside(page, drawing, "red");
    const shares = [
      (await widthOf(drawing, "red")) / distance,
      (lines[0]?.font ?? 0) / distance,
      (await rectOf(drawing, GREY)).width / distance,
    ];
    return { distance, shares };
  };
  const before = await sizes();
  await act(page, "zoomOut");
  await expect
    .poll(async () => (await sizes()).distance)
    .toBeLessThan(0.85 * before.distance);
  await expect
    .poll(async () =>
      Math.max(
        ...(await sizes()).shares.map((share, i) =>
          Math.abs(share / before.shares[i] - 1),
        ),
      ),
    )
    .toBeLessThan(0.12);
});

test("the closest view is at 4:1", async ({ page }) => {
  const { drawing } = await open(page, "one");
  const whole = await box(drawing, "red");
  await act(page, "zoomIn", 12);
  await expect
    .poll(async () =>
      Math.abs((await widthOf(drawing, "red")) / whole.width - 4),
    )
    .toBeLessThan(0.1);
  await act(page, "fit");
  await expect
    .poll(() => widthOf(drawing, "red"))
    .toBeLessThanOrEqual(whole.width + 1);
});

test("where letters would be under 5 px they are left out, and the boxes stay, to scale", async ({
  page,
}) => {
  const { drawing } = await open(page, "far");
  const told = (await toldSizes(page)).red;
  await expect
    .poll(async () => (await toldSizes(page)).red.width, {
      message: "the layout is told no size of a box",
    })
    .toBeGreaterThan(40);
  await expect
    .poll(async () => {
      const share = (await apart(drawing, "red", "blue")) / 6000;
      return Math.abs((await widthOf(drawing, "red")) - told.width * share);
    })
    .toBeLessThanOrEqual(1.5);
  await expect
    .poll(async () =>
      (await written(page)).filter(({ text }) => /Carci|Ulcer/.test(text)),
    )
    .toEqual([]);
});

test("a graph with a box node, hidden as it may be, is drawn to scale as a whole", async ({
  page,
}) => {
  const { drawing } = await open(page, "dots");
  // Two dots of radius 10, 200 units apart
  await expect
    .poll(async () => {
      const both = await rectOf(drawing, GREY);
      return (
        Math.max(Math.abs(both.width - 220), Math.abs(both.height - 20)) <= 2
      );
    })
    .toBe(true);
});

// A guard
test("a box for a type that no node has changes nothing, to the pixel, also with rectangles", async ({
  page,
}) => {
  const { drawing } = await open(page, "guard");
  const before = await pixels(drawing);
  await press(page, "Box");
  await settle(page);
  await expect.poll(async () => unlike(await pixels(drawing), before)).toBe(0);
});

test("fit leaves no part of a box outside, of the whole graph or of some of its nodes", async ({
  page,
}) => {
  const { drawing } = await open(page, "whole");
  await box(drawing, "red");
  const told = await toldSizes(page);
  // By how much the sides of a box are not in the proportion of the whole box, and whether it is off the edge
  const cut = async (name: Name) => {
    const { left, top, width, height } = await boxOf(drawing, name);
    const shown = await picture(drawing);
    const isWithin =
      left > 0 &&
      top > 0 &&
      left + width < shown.width - 1 &&
      top + height < shown.height - 1;
    const share = width / told[name].width;
    return isWithin ? Math.abs(height - told[name].height * share) : Infinity;
  };
  for (const name of ["red", "blue", "green", "violet"] as const)
    await expect.poll(() => cut(name)).toBeLessThanOrEqual(2);
  const { width: before } = await boxOf(drawing, "violet");
  await page.evaluate(() =>
    (window as unknown as InPage).graph.fitNodes(["violet"]),
  );
  await expect
    .poll(() => widthOf(drawing, "violet"))
    .toBeGreaterThan(1.2 * before);
  await expect.poll(() => cut("violet")).toBeLessThanOrEqual(2);
});

// The colour of the lines, also where it is mixed with another
const isLine = ([r, g, b]: Rgb) => r - g > 60 && b - g > 60;

test("lines, arrow heads and strokes end at the edge of a box, and none shines through one, whose fill may not be opaque or be none", async ({
  page,
}) => {
  const { drawing } = await open(page, "lines");
  await box(drawing, "blue");
  const told = await toldSizes(page);
  const { width, height } = (await drawing.boundingBox())!;
  const [cx, cy] = [Math.round(width / 2), Math.round(height / 2)];
  const half = { red: told.red.width / 2, blue: told.blue.width / 2 };
  const green = told.green.width / 2;
  const count = async (left: number, right: number, reach: number) => {
    const shown = await picture(drawing);
    let found = 0;
    for (let y = cy - reach; y <= cy + reach; y += 1)
      for (let x = left; x <= right; x += 1)
        if (isLine(shown.at(x, y))) found += 1;
    return found;
  };
  const within = (middle: number, side: number) =>
    count(
      Math.ceil(middle - side + 2),
      Math.floor(middle + side - 2),
      Math.floor(told.green.height / 2) - 2,
    );
  for (const [middle, side] of [
    [cx - 300, half.red],
    [cx, green],
    [cx + 300, half.blue],
  ])
    await expect.poll(() => within(middle, side)).toBe(0);
  // Right up to the edges: of the box that is text alone, and of the others
  for (const x of [
    cx - 300 + half.red + 2,
    cx - green - 3,
    cx + green + 3,
    cx + 300 - half.blue - 3,
  ])
    await expect
      .poll(() => count(Math.round(x), Math.round(x), 8))
      .toBeGreaterThan(0);
  // The arrow head, wider than its line, just before the box
  await expect
    .poll(() =>
      count(Math.round(cx - green - 5), Math.round(cx - green - 5), 8),
    )
    .toBeGreaterThanOrEqual(4);
  // The fill over the ground, not over the line
  await expect
    .poll(async () =>
      like([178, 226, 178])((await picture(drawing)).at(cx - green + 4, cy)),
    )
    .toBe(true);
});

test("a click, a double click, the menu, the pointer's rest and a drag count on the whole box, and not beside it", async ({
  page,
}) => {
  const { drawing } = await open(page, "pair");
  const { left, top, width, height } = await box(drawing, "red");
  // Far from the middle, where no dot would be
  const position = { x: left + width - 5, y: top + height - 5 };
  await drawing.click({ position: { x: left + width + 6, y: position.y } });
  await expect(events(page)).toHaveText(["background"]);
  await drawing.hover({ position });
  await expect(events(page).filter({ hasText: "point red" })).not.toHaveCount(
    0,
  );
  await drawing.click({ position, button: "right" });
  await expect(events(page).filter({ hasText: "menu red" })).toHaveCount(1);
  await drawing.click({ position });
  await expect(events(page).filter({ hasText: "click red" })).not.toHaveCount(
    0,
  );
  await drawing.dblclick({ position });
  await expect(events(page).filter({ hasText: "double red" })).not.toHaveCount(
    0,
  );
  await drag(page, drawing, { x: 0, y: 90 }, position);
  await expect
    .poll(async () => Math.abs((await boxOf(drawing, "red")).top - top - 90))
    .toBeLessThanOrEqual(3);
});

test("a selected box has the border of the state inside it and is no larger", async ({
  page,
}) => {
  const { drawing } = await open(page, "pair");
  const before = await box(drawing, "red");
  await press(page, "Select");
  await expect
    .poll(async () => {
      const border = await rectOf(drawing, SELECTED);
      return Math.max(
        Math.abs(border.left - before.left),
        Math.abs(border.top - before.top),
        Math.abs(border.width - before.width),
        Math.abs(border.height - before.height),
      );
    })
    .toBeLessThanOrEqual(1);
});

test("a muted box has the colour of the state, and its text fades with it", async ({
  page,
}) => {
  const { drawing } = await open(page, "pair");
  const { left, top, width, height } = await box(drawing, "red");
  await press(page, "Spotlight");
  // The strongest contrast of anything inside against the muted fill
  const inked = async () => {
    const shown = await picture(drawing);
    let most = 1;
    for (let y = top + 6; y < top + height - 6; y += 1)
      for (let x = left + 6; x < left + width - 6; x += 1)
        most = Math.max(most, contrast(shown.at(x, y), MUTED));
    return most;
  };
  await expect
    .poll(async () =>
      String((await picture(drawing)).at(left + 4, top + height / 2)),
    )
    .toBe(String(MUTED));
  await expect.poll(inked).toBeLessThan(8);
  await expect.poll(inked).toBeGreaterThan(1.2);
});

test("a thin border is still seen all around a box that is drawn small", async ({
  page,
}) => {
  const { drawing } = await open(page, "rims");
  await expect
    .poll(async () => {
      const inside = await rectOf(drawing, FILL.red);
      const border = await rectOf(drawing, [0, 255, 0]);
      return (
        inside.width > 10 &&
        border.width > inside.width &&
        border.height > inside.height
      );
    })
    .toBe(true);
});

const meets = ({ x, y, width, font }: Written, box: Rect) =>
  x < box.left + box.width &&
  x + width > box.left &&
  y - 0.8 * font < box.top + box.height &&
  y + 0.2 * font > box.top;
const outside = async (page: Page, rect: Rect) =>
  (await written(page)).filter((text) => !meets(text, rect));

test("the whole name of a box that is cut is shown off the box while it is pointed at, and at no other time", async ({
  page,
}) => {
  const { drawing } = await open(page, "names");
  const red = await box(drawing, "red");
  // Words that the box has cut off
  const whole = async () =>
    (await outside(page, red))
      .map(({ text }) => text)
      .join(" ")
      .includes("lesser curvature");
  await expect.poll(whole).toBe(false);
  await drawing.hover({ position: middleOf(red) });
  await expect.poll(whole).toBe(true);
});

test("no name is written for a box beside it, and the names of dots keep off boxes", async ({
  page,
}) => {
  const { drawing } = await open(page, "names");
  const boxes = [await box(drawing, "red"), await box(drawing, "blue")];
  const texts = async () => (await written(page)).map(({ text }) => text);
  await expect
    .poll(async () => (await texts()).filter((text) => text === "Cyst").length)
    .toBe(1);
  const dot = /Nodule|thyroid|gland/;
  await expect.poll(async () => (await texts()).join(" ")).toMatch(dot);
  await expect
    .poll(async () =>
      (await written(page)).filter(
        (text) => dot.test(text.text) && boxes.some((b) => meets(text, b)),
      ),
    )
    .toEqual([]);
});

test("in a graph with a box, dots 24 px apart with free room beside them all have their names at 1:1", async ({
  page,
}) => {
  const { drawing } = await open(page, "dot-names");
  const all = ["first", "second", "third", "fourth", "fifth"].map(
    (which) => `Carcinoma of the ${which} duct, grade 2`,
  );
  await expect
    .poll(async () => {
      const read = (await written(page)).map(({ text }) => text).join(" ");
      return all.filter((name) => !read.includes(name));
    })
    .toEqual([]);
  // At 1:1: five dots of 20 px, 24 px apart
  await expect
    .poll(async () => Math.abs((await rectOf(drawing, GREY)).height - 116))
    .toBeLessThanOrEqual(3);
});

test("the ring of the keyboard lies around the whole box", async ({ page }) => {
  const { drawing } = await open(page, "one");
  const rect = await box(drawing, "red");
  const button = page.getByRole("application").getByRole("button");
  await button.focus();
  await expect
    .poll(async () => {
      const at = (await drawing.boundingBox())!;
      const ring = (await button.boundingBox())!;
      // How far the ring reaches beyond the box, at each side
      const beyond = [
        at.x + rect.left - ring.x,
        at.y + rect.top - ring.y,
        ring.x + ring.width - (at.x + rect.left + rect.width),
        ring.y + ring.height - (at.y + rect.top + rect.height),
      ];
      return beyond.every((by) => by >= -1 && by <= 12);
    })
    .toBe(true);
});

const calls = (page: Page) => page.getByRole("status", { name: "Calls" });

/** Presses a button and waits until it has had the layout asked once more */
async function askedAgain(page: Page, name: string) {
  await expect(calls(page)).not.toHaveText("0");
  const before = await calls(page).innerText();
  await press(page, name);
  await expect(calls(page)).not.toHaveText(before);
}

test("with a box, another font of the page has the layout asked again with the new sizes", async ({
  page,
}) => {
  await open(page, "pair");
  const before = (await toldSizes(page)).red;
  await askedAgain(page, "Larger");
  await expect
    .poll(async () => (await toldSizes(page)).red.height)
    .toBeGreaterThan(before.height);
});

test("when the layout is asked again for another width the whole graph is seen again", async ({
  page,
}) => {
  const { drawing } = await open(page, "grow");
  await box(drawing, "red");
  const first = await apart(drawing, "red", "blue");
  await askedAgain(page, "Narrow");
  await expect
    .poll(async () => (await apart(drawing, "red", "blue")) < first - 200)
    .toBe(true);
  await expect
    .poll(async () =>
      Math.abs(
        (await widthOf(drawing, "red")) - (await toldSizes(page)).red.width,
      ),
    )
    .toBeLessThanOrEqual(1);
});

test("a view that the user has moved stays where it is when a box gets another size", async ({
  page,
}) => {
  const { drawing } = await open(page, "pair");
  const whole = await box(drawing, "blue");
  await act(page, "zoomIn");
  await expect
    .poll(() => widthOf(drawing, "blue"))
    .toBeGreaterThan(whole.width * 1.2);
  const closer = await widthOf(drawing, "blue");
  await askedAgain(page, "Rename");
  await settle(page);
  await expect
    .poll(async () => Math.abs((await widthOf(drawing, "blue")) - closer))
    .toBeLessThanOrEqual(1);
});

test("a built-in layout draws boxes with their names", async ({ page }) => {
  const { drawing } = await open(page, "builtin");
  await box(drawing, "red");
  await expect
    .poll(async () => (await linesIn(page, drawing, "red")).join(" "))
    .toBe("Carcinoma of the urinary bladder");
});

test("the overview map has a box as a rectangle, to scale", async ({
  page,
}) => {
  const { drawing } = await open(page, "pair");
  await box(drawing, "red");
  const map = page.locator(".skg-minimap");
  const shares = async (of: Locator) => {
    const distance = await apart(of, "red", "blue");
    const { width, height } = await boxOf(of, "red");
    return [width / distance, height / distance];
  };
  const [width, height] = await shares(drawing);
  await expect
    .poll(async () => {
      const [w, h] = await shares(map);
      return Math.max(Math.abs(w - width), Math.abs(h - height));
    })
    .toBeLessThan(0.07);
});

test("a picture has the boxes as they are on the screen, with their text", async ({
  page,
}) => {
  const { drawing } = await open(page, "pair");
  await box(drawing, "red");
  const told = (await toldSizes(page)).red;
  // Chromium now and then never hands over the bytes of a picture, more often where a test records what is written; the
  // package then writes it another way after 10 seconds (src/lib/picture.ts)
  await expect
    .poll(
      async () => {
        const png = await page
          .evaluate(async () => {
            const { graph } = window as unknown as InPage;
            const blob = await graph.toPng({ whole: true, scale: 1 });
            const bytes = new Uint8Array(await blob.arrayBuffer());
            let binary = "";
            for (let i = 0; i < bytes.length; i += 0x8000)
              binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            return btoa(binary);
          })
          .catch(() => "");
        if (!png) return "no picture";
        const shown = search(await decode(page, png));
        const red = shown.find(like(FILL.red));
        const { left, top, width, height } = red;
        let inked = 0;
        for (let y = top + 4; y < top + height - 4; y += 1)
          for (let x = left + 4; x < left + width - 4; x += 1)
            if (contrast(shown.at(x, y), FILL.red) > 2) inked += 1;
        return (
          Math.abs(width - told.width) <= 2 &&
          Math.abs(height - told.height) <= 2 &&
          inked > 40
        );
      },
      { timeout: 20_000 },
    )
    .toBe(true);
});

// The script files a page asks for, by their paths
function scriptsOf(page: Page) {
  const asked = new Set<string>();
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.endsWith(".js")) asked.add(pathname);
  });
  return asked;
}

test("what boxes need is fetched only when the data have one, and no picture without its boxes is seen before", async ({
  page,
  context,
}) => {
  const asked: Set<string>[] = [];
  for (const query of ["&plain", ""]) {
    const one = await context.newPage();
    asked.push(scriptsOf(one));
    await open(one, `pair${query}`);
    await one.close();
  }
  const [plain, boxed] = asked;
  const more = [...boxed].filter((path) => !plain.has(path));
  expect(more, "no file is fetched for boxes alone").not.toEqual([]);

  let arrive = () => undefined as void;
  const gate = new Promise<void>((done) => (arrive = done));
  let held = 0;
  await page.route(
    (url) => more.includes(url.pathname),
    async (route) => {
      held += 1;
      await gate;
      await route.continue();
    },
  );
  const done = new Set<string>();
  page.on("requestfinished", (request) =>
    done.add(new URL(request.url()).pathname),
  );
  await hearTexts(page);
  await page.goto("/?case=boxes-pair");
  const drawing = page.getByRole("img", { name: /^Boxes: / });
  await expect.poll(() => held).toBeGreaterThan(0);
  // All else that the page without a box has is there
  await expect
    .poll(() => [...plain].filter((path) => !done.has(path)))
    .toEqual([]);
  await settle(page);
  await expect(drawing).toHaveAttribute("aria-busy", "true");
  // Neither a node in its colour, as a dot would be, nor a name
  await expect.poll(() => widthOf(drawing, "red")).toBe(0);
  await expect.poll(async () => (await written(page)).length).toBe(0);
  arrive();
  await box(drawing, "red");
});
