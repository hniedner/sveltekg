// The three ways of labels, at the writer: what is written, on which ground and in which form. The canvas records what
// it is told, and the drawing library is a fake that says where things are (test/label-stage.ts). The counting on whole
// graphs is in names-pills.test.ts, the pixels in site/browser/label-ways.spec.ts.
import { expect, test } from "vitest";
import {
  NEAR,
  SIZE,
  stage,
  SURFACE,
  withFonts,
  type Ink,
} from "../../test/label-stage.ts";
import type { GraphData } from "./data.ts";
import type { Places } from "./layout/place.ts";

withFonts();

type Staged = ReturnType<typeof stage>;
type Point = { readonly x: number; readonly y: number };

// The writing of a text, and the grounds and borders that lie around it
const written = (drawn: readonly Ink[], text: string) =>
  drawn.find((it) => it.does === "fill" && it.text === text)!;
const around = (drawn: readonly Ink[], does: Ink["does"], text: string) => {
  const { x, y, width } = written(drawn, text);
  return drawn.filter(
    (it) =>
      it.does === does &&
      it.x <= x &&
      it.x + it.width >= x + width &&
      it.y <= y &&
      it.y + it.height >= y,
  );
};

// Whether a box reaches into a dot
const isOn = (box: Ink, at: Point, radius = SIZE) =>
  Math.hypot(
    at.x - Math.max(box.x, Math.min(at.x, box.x + box.width)),
    at.y - Math.max(box.y - 6, Math.min(at.y, box.y + 6)),
  ) < radius;

// A layout that says nothing of where names stand
function free(of: Staged, data: GraphData): Staged {
  const naming = {
    order: data.nodes.map(({ id }) => id),
    ranks: new Map(),
    parents: new Map(),
  };
  of.it.moved({ arrived: true, naming });
  return of;
}
// Nodes by their ids, places and names, in units of 8 pixels, in the view that shows the whole graph: closer than that
// more may lie under a name
function graphOf(
  spots: Record<string, [number, number, string?]>,
  edges: GraphData["edges"] = [],
) {
  const data: GraphData = {
    nodes: Object.entries(spots).map(([id, [, , label = ""]]) => ({
      id,
      label,
    })),
    edges,
  };
  const places: Places = new Map(
    Object.entries(spots).map(([id, [x, y]]) => [id, { x, y }]),
  );
  const made = free(stage(data, places), data);
  made.enlarge(NEAR);
  return made;
}

test.each([
  ["hovered", (it: Staged) => it.mark("a", "isHovered")],
  ["selected", (it: Staged) => it.mark("a", "selected")],
  ["spotlit", (it: Staged) => it.mark("a", "spotlit")],
  ["the keyboard is on", (it: Staged) => it.current("a")],
])(
  "with labels off only the name of the node that is %s is written, on a ground",
  (_, single) => {
    const it = stage();
    // Where all four have their names with labels as they are by default
    it.zoomTo(NEAR);
    it.way("off");
    expect(it.texts()).toEqual([]);
    single(it);
    expect(it.texts()).toEqual(["Label a"]);
    expect(around(it.look(), "plate", "Label a")).toMatchObject([
      { colour: SURFACE },
    ]);
  },
);

test("with labels off the name of the hovered node takes free ground, not that of the dot at its right", () => {
  const it = graphOf({
    a: [0, 0, "Label a"],
    beside: [4, 0],
    other: [0, -30, "Label other"],
  });
  it.way("off");
  it.mark("a", "isHovered");
  expect(it.texts()).toEqual(["Label a"]);
  const name = written(it.look(), "Label a");
  expect(isOn(name, it.spot("beside"))).toBe(false);
});

test("with pills each name stands on a rounded ground in the surface's colour with a thin border", () => {
  const it = stage();
  it.zoomTo(NEAR);
  it.way("pills");
  const drawn = it.look();
  const names = drawn.filter(({ does }) => does === "fill");
  expect(names).toHaveLength(4);
  for (const { text } of names) {
    expect(around(drawn, "plate", text)).toMatchObject([
      { colour: SURFACE, isRounded: true },
    ]);
    const borders = around(drawn, "border", text);
    expect(borders).toMatchObject([{ isRounded: true }]);
    expect(borders[0].line).toBeLessThan(2);
  }
});

// How much a border stands out: how wide it is and how much of its colour shows
const strength = ({ line, alpha, colour }: Ink) =>
  line * alpha * Number(/rgba\([^)]*,\s*([\d.]+)\)/.exec(colour)?.[1] ?? 1);

test.each([
  ["hovered", (it: Staged) => it.mark("a", "isHovered")],
  ["selected", (it: Staged) => it.mark("a", "selected")],
  ["the keyboard is on", (it: Staged) => it.current("a")],
])(
  "with pills the pill of the node that is %s has a stronger border than the others",
  (_, single) => {
    const it = stage();
    it.zoomTo(NEAR);
    it.way("pills");
    single(it);
    const drawn = it.look();
    const [own, other] = ["Label a", "Label c"].map((text) => {
      const [border] = around(drawn, "border", text);
      return border ? strength(border) : 0;
    });
    expect(other).toBeGreaterThan(0);
    expect(own).toBeGreaterThan(other);
  },
);

// A node with a long name between `count` lines of other nodes on each side, which run up and down past every place
// where its name could stand: any of them cuts `count` lines or more
const LONG = "Abcdefghijklmnopqrst";
function fenced(count: number) {
  const spots: Record<string, [number, number, string?]> = { a: [0, 0, LONG] };
  const edges = [-1, 1].flatMap((side) =>
    Array.from({ length: count }, (_, i) => {
      const x = (side * (16 + 6 * i)) / NEAR;
      const [top, foot] = [`top${side}${i}`, `foot${side}${i}`];
      spots[top] = [x, 250];
      spots[foot] = [x, -250];
      return { source: top, target: foot };
    }),
  );
  return graphOf(spots, edges);
}

test("with pills a name may cover up to eight lines of other nodes, and no more", () => {
  const eight = fenced(8);
  eight.way("pills");
  expect(eight.texts()).toEqual([LONG]);
  expect(around(eight.look(), "plate", LONG)).toMatchObject([
    { isRounded: true },
  ]);
  const nine = fenced(9);
  nine.way("pills");
  expect(nine.texts()).toEqual([]);
});

test("with pills a name takes free ground before it covers a line", () => {
  // A line of two others runs past the node at its right
  const it = graphOf({ a: [0, 0, "Label a"], top: [5, 250], foot: [5, -250] }, [
    { source: "top", target: "foot" },
  ]);
  it.way("pills");
  const plates = around(it.look(), "plate", "Label a");
  expect(plates).toMatchObject([{ isRounded: true }]);
  const [{ x, width }] = plates;
  const line = it.spot("a").x + 5 * NEAR;
  expect(x > line || x + width < line).toBe(true);
});

test.each(["off", "plain", "pills"])(
  "with labels %s the label of the hovered edge is written in italics on a ground with square corners, and no other edge's",
  (way) => {
    const it = stage();
    // The stage's own font is italic
    it.element.style.font = "16px Georgia";
    it.zoomTo(NEAR);
    it.way(way);
    it.hoverEdge(1);
    const drawn = it.look();
    expect(it.texts().filter((text) => !text.startsWith("Label"))).toEqual([
      "part of",
    ]);
    expect(written(drawn, "part of").font).toMatch(/^italic /);
    expect(around(drawn, "plate", "part of")).toMatchObject([
      { colour: SURFACE, isRounded: false },
    ]);
    const names = drawn.filter(
      ({ does, text }) => does === "fill" && text.startsWith("Label"),
    );
    expect(names.filter(({ font }) => font.startsWith("italic"))).toEqual([]);
  },
);

test("the label of the hovered edge takes free ground along it rather than cover a dot, and shows where there is none", () => {
  const edges = [{ source: "a", target: "c", label: "part of" }];
  // A third node stands where the middle of the edge is
  const it = graphOf({ a: [0, 0], c: [40, 0], in: [20, 0] }, edges);
  it.hoverEdge(0);
  const label = written(it.look(), "part of");
  expect(isOn(label, it.spot("in"))).toBe(false);
  // Still at its edge
  expect(label.x + label.width / 2).toBeGreaterThan(it.spot("a").x);
  expect(label.x + label.width / 2).toBeLessThan(it.spot("c").x);
  expect(Math.abs(label.y - it.spot("a").y)).toBeLessThan(30);
  // So far away that the dots touch there is no free ground
  it.zoomTo(1);
  expect(it.texts()).toContain("part of");
});
