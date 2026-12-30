// What the labels of a drawing are told, and how they fit a small view.
import { expect, test } from "vitest";
import { COLUMN, stage, withFonts } from "../../test/label-stage.ts";
import { wholeView } from "../../test/whole-view.ts";
import type { Cover } from "./names/choice.ts";
import { wordsOf } from "./names/spots.ts";

withFonts();

test("told another way of labels it has the graph drawn again, and told the way it has, not", () => {
  const { way, redraw } = stage();
  way("plain");
  expect(redraw).not.toHaveBeenCalled();
  way("pills");
  expect(redraw).toHaveBeenCalledTimes(1);
  way("pills");
  expect(redraw).toHaveBeenCalledTimes(1);
});

test("told that a size is at rest it has the graph fitted first, and drawn again only where the names are yet to be chosen for it", () => {
  const { it, look, resize, redraw } = stage();
  const done: string[] = [];
  redraw.mockImplementation(() => done.push("drawn"));
  look();
  it.rest(() => done.push("fitted"));
  expect(done.splice(0)).toEqual(["fitted"]);
  resize(700, 1500);
  it.rest(() => done.push("fitted"));
  expect(done.splice(0)).toEqual(["fitted", "drawn"]);
  // Here fitting it has the names chosen by itself
  resize(600, 1400);
  it.rest(() => {
    done.push("fitted");
    look();
  });
  expect(done.splice(0)).toEqual(["fitted"]);
});

test("told that other parts lie over the drawing it is drawn again, with no name under them", () => {
  const covers: Cover[] = [];
  const { covered, drawnLabels } = wholeView(COLUMN, {
    ...{ view: { width: 800, height: 600 }, way: "plain", covers },
  });
  const texts = () =>
    drawnLabels().flatMap(({ does, text }) => (does === "fill" ? [text] : []));
  const before = texts();
  expect(before).toHaveLength(COLUMN.nodes.length);
  covers.push({ x: 0, y: 0, width: 800, height: 600 });
  // Nobody has said so yet
  expect(texts()).toEqual(before);
  expect(covered()).toBe(1);
  expect(texts()).toEqual([]);
});

test("the names reach as far for a graph that has changed since its names were chosen as for one that has none yet", () => {
  const { it, look } = stage();
  const first = it.ends(1);
  expect(first.length).toBeGreaterThan(0);
  look();
  it.changed();
  expect(it.ends(1)).toEqual(first);
});

const LONG = "a concept whose name is long enough for two lines and more";

test.each([
  ["a narrow view", 320, 64, 110],
  ["a wider one", 800, 110, 250],
])(
  "in %s a selected name is written whole, or cut, on lines as wide as the view allows",
  (_, width, over, most) => {
    const { it, look, resize, pan, mark } = stage(
      {
        nodes: [
          { id: "a", label: LONG },
          { id: "b", label: "" },
        ],
        edges: [],
      },
      new Map([
        ["a", { x: 0, y: 0 }],
        ["b", { x: 150, y: 0 }],
      ]),
    );
    // No layout has left room for it: it takes what a name may
    const naming = { order: ["a", "b"], ranks: new Map(), parents: new Map() };
    it.moved({ arrived: true, naming });
    mark("a", "selected");
    resize(width, 600);
    pan(-70, -300);
    const lines = look().filter(({ does }) => does === "fill");
    const widest = Math.max(...lines.map((line) => line.width));
    expect(widest).toBeGreaterThan(over);
    expect(widest).toBeLessThanOrEqual(most);
  },
);

test("where a graph is seen whole with smaller letters, none is smaller than 11 px", () => {
  const nodes = Array.from({ length: 50 }, (_, i) => ({
    id: `n${i}`,
    label: `n${i}`,
  }));
  const places = new Map(
    nodes.map(({ id }, i) => [
      id,
      { x: (i % 5) * 130, y: Math.floor(i / 5) * 50 },
    ]),
  );
  const { look, resize, element } = stage({ nodes, edges: [] }, places);
  element.style.font = "12px Georgia";
  resize(800, 600);
  const heights = look().flatMap(({ does, height }) =>
    does === "fill" ? [height] : [],
  );
  expect(heights.length).toBeGreaterThan(0);
  for (const height of heights) expect(height).toBeCloseTo(11, 6);
});

test("a layout is told the names as large as they are written by then, also before any was drawn", () => {
  const { it, element } = stage();
  // Half as wide as the font is high, a character, by this canvas
  expect(it.ruler().width("four")).toBe(32);
  element.style.font = "20px Georgia";
  expect(it.ruler().width("four")).toBe(40);
});

test("what a layout has measured is kept for its graph, also of names that the graph before had", () => {
  const { it, look, measured } = stage();
  look();
  it.moved({ arrived: true });
  const { width } = it.ruler();
  for (const { label } of COLUMN.nodes)
    [label, ...wordsOf(label)].forEach(width);
  measured();
  it.moved({ arrived: true });
  look();
  expect(measured()).toBe(0);
});
