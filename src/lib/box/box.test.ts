// One box, measured: its size, what is painted of it on the screen, where its whole name goes, and the room it takes.
// How it looks in a browser: site/browser/node-boxes.spec.ts
import { afterEach, expect, test, vi } from "vitest";
import { Box, inkOn } from "./box.ts";
import type { BoxSeen } from "./drawn.ts";
import { TOOLS } from "./tools.ts";

afterEach(() => void vi.unstubAllGlobals());

// A letter is 10 px wide and a line 12 px high, so this box is 88 by 42 px at 1:1
const width = (text: string) => 10 * text.length;
const LINE = 12;
const boxOf = (lines = ["abcdef", "gh"], note?: string) =>
  new Box(TOOLS, { lines, isCut: false }, note, width, LINE);

const SEEN: BoxSeen = {
  ...{ x: 100, y: 50, share: 1, fill: "#000000" },
  border: { color: "#ff0000", width: 4 },
  ...{ ink: undefined, muted: false },
};

/** A context that keeps what is painted, in pixels of the screen, on a canvas of 400 by 300 px of the page */
function screen(ratio: number) {
  vi.stubGlobal("devicePixelRatio", ratio);
  const texts: object[] = [];
  const rims: object[] = [];
  let [scale, dx, dy] = [ratio, 0, 0];
  const placed = (x: number, y: number) => [x * scale + dx, y * scale + dy];
  let path = [{ left: 0, top: 0, width: 9, height: 9, radius: 0 }];
  const context = {
    canvas: { width: 400 * ratio, height: 300 * ratio },
    ...{ fillStyle: "", strokeStyle: "", lineWidth: 3 },
    ...{ globalAlpha: 0.5, direction: "rtl" },
    setTransform: (a: number, ...[, , , e, f]: number[]) =>
      void ([scale, dx, dy] = [a, e, f]),
    beginPath: () => void (path = []),
    roundRect: (x: number, y: number, w: number, h: number, radius: number) => {
      const [left, top] = placed(x, y);
      const sides = { width: w * scale, height: h * scale };
      path.push({ left, top, ...sides, radius: radius * scale });
    },
    stroke: () => {
      const { strokeStyle: color, lineWidth, globalAlpha: alpha } = context;
      const line = lineWidth * scale;
      rims.push(...path.map((rect) => ({ ...rect, color, line, alpha })));
    },
    fillText: (text: string, x: number, y: number) => {
      const [left, middle] = placed(x, y);
      const { fillStyle: color, globalAlpha: alpha, direction } = context;
      texts.push({ text, left, middle, scale, color, alpha, direction });
    },
  };
  return {
    context: context as unknown as CanvasRenderingContext2D,
    texts,
    rims,
  };
}

function painted(seen: Partial<BoxSeen>, ratio = 1, box = boxOf()) {
  const { context, texts, rims } = screen(ratio);
  box.write(context, LINE, { ...SEEN, ...seen });
  return { texts, rims };
}

test("a box is as wide as its widest line and as high as all of them, with room around", () => {
  expect(boxOf()).toMatchObject({ w: 88, h: 42 });
  expect(boxOf(["abc"], "a longer note")).toMatchObject({ w: 158, h: 42 });
});

test("boxes of one size that have other lines are not taken for each other", () => {
  expect(boxOf(["ab"]).said).not.toBe(boxOf(["cd"]).said);
  expect(boxOf(["ab"]).said).toBe(boxOf(["ab"]).said);
});

test.each([1, 2])(
  "the lines stand a line apart about the middle of the box, from its left side, on a screen with %i pixels to one",
  (ratio) => {
    const { texts } = painted({ share: 0.5 }, ratio);
    const look = { color: "rgb(255, 255, 255)", alpha: 1, direction: "ltr" };
    const left = ratio * (100 + 0.5 * (14 - 44));
    const row = (text: string, down: number) => ({
      ...{ text, left, middle: ratio * (50 + 0.5 * down) },
      ...{ scale: 0.5 * ratio, ...look },
    });
    expect(texts).toEqual([row("abcdef", -6), row("gh", 6)]);
  },
);

test("the letters are black on a light fill and white on a dark one, or in the colour that the look gives them, and pale where muted", () => {
  expect(painted({ fill: "#ffffff" }).texts[0]).toMatchObject({
    color: "rgb(0, 0, 0)",
  });
  expect(painted({}).texts[0]).toMatchObject({ color: "rgb(255, 255, 255)" });
  expect(painted({ ink: "#123456", muted: true }).texts[0]).toMatchObject({
    color: "#123456",
    alpha: 0.4,
  });
  expect(inkOn(TOOLS, "#eeeeee")).toBe("rgb(0, 0, 0)");
});

test.each([
  ["Arabic", "مرض"],
  ["Hebrew", "מחלה"],
  ["Syriac", "ܐܒܓ"],
  ["Thaana", "ދިވެ"],
  ["Nko", "ߒߞߏ"],
  ["Adlam", "𞤀𞤣𞤤"],
])(
  "a line in %s letters, which are written from the right, has its own direction",
  (_, text) => {
    const { texts } = painted({}, 1, boxOf([`${text}.`]));
    expect(texts).toMatchObject([{ text: `\u2068${text}.\u2069` }]);
  },
);

test("a line in Latin letters is written as it is", () => {
  const { texts } = painted({}, 1, boxOf(["a (1)."]));
  expect(texts).toMatchObject([{ text: "a (1)." }]);
});

test.each([
  ["reaching into it from the left", -22, 50, true],
  ["left of it", -22.5, 50, false],
  ["reaching into it from the right", 422, 50, true],
  ["right of it", 422.5, 50, false],
  ["reaching into it from above", 100, -10.5, true],
  ["above it", 100, -11, false],
  ["reaching into it from below", 100, 310.5, true],
  ["below it", 100, 311, false],
])(
  "a box %s of the view is painted only if a part of it can be seen",
  (_, x, y, isSeen) => {
    const { rims, texts } = painted(
      { x, y, share: 0.5, border: { color: "#ff0000", width: 1.5 } },
      2,
    );
    expect([rims.length > 0, texts.length > 0]).toEqual([isSeen, isSeen]);
  },
);

// Letters of 10 px at 1:1
test.each([
  [0.5, 2],
  [0.49, 0],
])(
  "at a share of %s of its size a box has %i lines of letters: smaller than 5 px they are left out",
  (share, lines) => {
    expect(painted({ share }).texts).toHaveLength(lines);
  },
);

test("a border that is thin on the screen is painted whole pixels in, round, in its colour and not faded", () => {
  const border = { color: "#00ff00", width: 1.5 };
  expect(painted({ share: 0.5, border }, 2).rims).toEqual([
    {
      ...{ left: 156.75, top: 79.75, width: 86.5, height: 40.5 },
      ...{ radius: 6, color: "#00ff00", line: 1.5, alpha: 1 },
    },
  ]);
});

test("on a screen with one pixel to one of the page it is as much smaller as the box", () => {
  const border = { color: "#00ff00", width: 3 };
  expect(painted({ share: 0.5, border }).rims).toMatchObject([
    { left: 78.75, top: 40.75, width: 42.5, height: 19.5, radius: 3 },
  ]);
});

test("a border of less than a pixel of the screen is painted one pixel wide", () => {
  const border = { color: "#00ff00", width: 1 };
  expect(painted({ share: 0.25, border }).rims).toMatchObject([
    { line: 1, width: 21 },
  ]);
});

test.each([
  ["no border", 0],
  ["a border of two pixels of the screen, which the drawing has itself", 4],
])("nothing is painted around a box with %s", (_, borderWidth) => {
  const border = { color: "#00ff00", width: borderWidth };
  expect(painted({ share: 0.5, border }).rims).toEqual([]);
});
