// What the pen tells the canvas: where the lines of a name and of an edge's label stand, what they stand on, and in which
// font. When a name is written at all is for labels-written.test.ts.
import { expect, test } from "vitest";
import {
  INK,
  recorder,
  SURFACE,
  withFonts,
  type Ink,
} from "../../test/label-stage.ts";
import { Pen } from "./label-pen.ts";
import { BEYOND } from "./label-text.ts";

withFonts();

const SIDES = { width: 400, height: 300 };
const AT = { x: 100, y: 120 };

function pen() {
  const element = document.createElement("div");
  element.style.color = INK;
  element.style.backgroundColor = SURFACE;
  element.style.font = "16px Georgia";
  const canvas = document.createElement("canvas");
  element.append(canvas);
  document.body.append(element);
  const { drawn, measured } = recorder(canvas);
  const it = new Pen(canvas, element);
  it.begin(SIDES);
  const of = (does: Ink["does"]) => drawn().filter((ink) => ink.does === does);
  return { it, element, of, measured };
}

const block = (lines: string[], side: "above" | "below" | "right" = "right") =>
  ({ lines, side, w: 60, h: 20 * lines.length + 4 }) as const;

const centre = ({ x, y, width }: Ink) => ({ x: x + width / 2, y });

test("the lines of a name are a line apart, evenly about its place", () => {
  const { it, of } = pen();
  it.block(block(["one", "two", "six"]), AT, "nothing");
  const downs = of("fill").map(({ y }) => y - AT.y);
  [-it.height, 0, it.height].forEach((down, i) =>
    expect(downs[i]).toBeCloseTo(down, 10),
  );
});

test("a name that is cut to the same width again is not measured again, until texts are to be measured anew", () => {
  const { it, measured } = pen();
  const cut = (most: number) => [
    it.cut("A name of many words", most),
    measured(),
  ];
  const [first, times] = cut(80);
  expect(times).toBeGreaterThan(0);
  expect(cut(80)).toEqual([first, 0]);
  expect(cut(120)[0]).not.toBe(first);
  it.forget();
  expect(cut(80)).toEqual([first, times]);
});

test("what is measured of names for one graph is not kept for the next", () => {
  const { it, measured } = pen();
  it.cut("A name of many words", 80);
  const times = measured();
  it.next();
  it.cut("A name of many words", 80);
  expect(measured()).toBe(times);
});

test("another language is another font, whichever it was before", () => {
  const { it, element } = pen();
  element.setAttribute("lang", "ja");
  expect(it.takeFont()).toBe(true);
  expect(it.takeFont()).toBe(false);
  element.setAttribute("lang", "ko");
  expect(it.takeFont()).toBe(true);
});

test("a plate reaches beyond its text at both sides", () => {
  const { it, of } = pen();
  it.block(block(["one"]), AT, "plate");
  const [plate] = of("plate");
  expect(plate.width).toBe(60 + 2 * BEYOND);
  expect(plate.x).toBe(AT.x - 30 - BEYOND);
});

// Its lines leave more free than letters need: the pill is less high than they are
test.each([
  ["above", "ends where its lines end, towards the node below", 1, 1],
  ["below", "begins where its lines begin, towards the node above", -1, -1],
  ["right", "has its middle at that of its lines, beside the node", 0, 0],
] as const)("a pill %s its node %s", (side, _, edge, end) => {
  const { it, of } = pen();
  const written = block(["one"], side);
  it.block(written, AT, "pill");
  const [pill] = of("border");
  expect(pill.height).toBeLessThan(written.h);
  const nearer = pill.y + (pill.height * (1 + edge)) / 2;
  expect(nearer).toBeCloseTo(AT.y + (end * written.h) / 2, 10);
});

test("measuring the label of an edge leaves the font of the names as it was", () => {
  const { it, of } = pen();
  it.slantedWidth("is a");
  it.block(block(["Heart"]), AT, "nothing");
  expect(of("fill")[0].font).not.toContain("italic");
});

test("the label of an edge is measured anew in another font", () => {
  const { it, element } = pen();
  const before = it.tagOf(["part of"]).width;
  element.style.fontSize = "32px";
  it.begin(SIDES);
  expect(it.tagOf(["part of"]).width).toBeGreaterThan(before * 1.5);
});

test("a line of an edge's label is cut so that it fits with its ground", () => {
  const { it } = pen();
  const cut = it.cutTag("a relation with a long name", 100);
  expect(cut).toMatch(/^a rel.*…$/);
  expect(it.tagOf([cut]).width).toBeLessThanOrEqual(100);
});

test("the label of an edge is slanted, its lines centred on a ground that holds them, with a sharp border", () => {
  const { it, of } = pen();
  it.tag(["a longer line", "of"], AT);
  const [ground] = of("plate");
  const [border] = of("border");
  const lines = of("fill");
  [-it.height / 2, it.height / 2].forEach((down, i) =>
    expect(lines[i].y - AT.y).toBeCloseTo(down, 10),
  );
  for (const line of lines) {
    expect(line.font).toContain("italic");
    expect(centre(line).x).toBe(AT.x);
    expect(line.x - ground.x).toBeGreaterThanOrEqual(BEYOND);
  }
  expect(ground.height).toBeGreaterThanOrEqual(2 * it.height);
  expect(ground.x + ground.width / 2).toBe(AT.x);
  expect(ground.y + ground.height / 2).toBe(AT.y);
  expect(border).toMatchObject({
    ...{ x: ground.x, y: ground.y },
    ...{ width: ground.width, height: ground.height, join: "miter" },
  });
});

test("after the label of an edge a name is written where it belongs, upright", () => {
  const { it, of } = pen();
  it.tag(["is a"], { x: 300, y: 200 });
  it.block(block(["one"]), AT, "nothing");
  const name = of("fill")[1];
  expect(name.x).toBe(AT.x - 30);
  expect(name.y).toBe(AT.y);
  expect(name.font).not.toContain("italic");
});

// The stylesheet hands each token on to a property by which the browser computes it (src/lib/styles.css)
test.each([
  ["--skg-pill", "outlineColor", "plate"],
  ["--skg-pill-text", "textDecorationColor", "fill"],
] as const)(
  "a colour of the application's in %s is painted on the pills",
  (token, computed, does) => {
    const { it, element, of } = pen();
    element.style.setProperty(token, "rgb(0, 64, 128)");
    element.style[computed] = "rgb(0, 64, 128)";
    it.begin(SIDES);
    it.block(block(["one"]), AT, "pill", { color: "#ff0000" });
    expect(of(does)[0].colour).toBe("rgb(0, 64, 128)");
  },
);

test("what else is written on the canvas has the pen's font and line height, and leaves the pen as it was", () => {
  const { it, of } = pen();
  it.also((context, line) => {
    expect(line).toBe(it.height);
    context.fillStyle = "#123456";
    context.fillText("more", 0, 0);
  });
  it.also((context) => context.fillText("after", 0, 0));
  const [more, after] = of("fill");
  expect([more.text, more.colour]).toEqual(["more", "#123456"]);
  expect(more.font).toContain("16px");
  expect(after.colour).not.toBe("#123456");
});
