// What makes names be chosen anew, and that it is told in small parts: the page goes on between them.
import { expect, test } from "vitest";
import type { Graph, Name } from "./named.ts";
import { isSame, widthsOf } from "./same.ts";
import { finished } from "./parts.ts";
import type { Text } from "./spots.ts";

const COUNT = 50;
const textOf = (letter: number, narrow = letter): Text => ({
  width: (text) => (text.includes("9") ? narrow : letter) * text.length,
  height: 16,
  cut: (text) => text,
  most: 200,
});
const TEXT = textOf(6);

const nameOf = (i: number, more: Partial<Name>): Name => ({
  ...{ label: `Name of ${i}`, x: 0.1 * i, y: i, size: 10, heads: 0 },
  ...{ marked: false, leads: false, rank: 0 },
  room: { side: "right", lines: 1, width: 90 },
  ...more,
});
// `more`: of the last name
const graphOf = (more: Partial<Name> = {}, bend = 0): Graph => ({
  names: Array.from({ length: COUNT }, (_, i) =>
    nameOf(i, i === COUNT - 1 ? more : {}),
  ),
  ways: [{ points: [0, 0, 5, bend, 9, 9], from: 0, to: 1 }],
  marks: [{ x: 1, y: 1, r: 2, ox: 0, oy: 0, free: 4, at: 1 }],
});
const REST = [{ whole: 1, far: 0.25 }, 200];

const graph = graphOf();
const before = { graph, rest: REST, widths: finished(widthsOf(graph, TEXT)) };
const compare = (now: Graph, rest: readonly unknown[] = REST, text = TEXT) =>
  finished(isSame(now, rest, text, before));

test("the same graph in the same view and font is told as such, wherever its names stood", () => {
  expect(compare(graphOf())).toBe(true);
  const spot = { from: 1, ground: false, lines: ["Name"], side: "left" };
  const kept = spot as unknown as Name["kept"];
  expect(compare(graphOf({ kept }))).toBe(true);
});

test("another last digit of a place or a zoom makes no other graph", () => {
  const x = 0.1 * (COUNT - 1);
  expect(compare(graphOf({ x: x * (1 + 1e-12) }))).toBe(true);
  expect(compare(graph, [{ whole: 1 + 1e-12, far: 0.25 }, 200])).toBe(true);
  expect(compare(graphOf({ x: x + 0.01 }))).toBe(false);
});

test.each<[string, Graph]>([
  ["a label", graphOf({ label: "Another" })],
  ["the size of a node", graphOf({ size: 11 })],
  ["the room for a name", graphOf({ room: undefined })],
  ["a side of that", graphOf({ room: { side: "left", lines: 1, width: 90 } })],
  ["a rank", graphOf({ rank: 1 })],
  ["a line", graphOf({}, 1)],
  ["one node less", { ...graph, names: graph.names.slice(1) }],
  ["no arrow", { ...graph, marks: [] }],
])("names are chosen anew for another graph: %s", (_, now) => {
  expect(compare(now)).toBe(false);
});

test("names are chosen anew in another view, and in another font, also where that has only some of the letters", () => {
  expect(compare(graph, [{ whole: 2, far: 0.25 }, 200])).toBe(false);
  expect(compare(graph, REST, textOf(7))).toBe(false);
  expect(compare(graph, REST, textOf(6, 8))).toBe(false);
});

test("without a choice before there is nothing that could be the same", () => {
  expect(finished(isSame(graph, REST, TEXT, undefined))).toBe(false);
});

const partsOf = (now: Graph) => {
  const work = isSame(now, REST, TEXT, before);
  let parts = 1;
  while (!work.next().done) parts += 1;
  return parts;
};

test("it is told in parts, one for each name at least, and no longer than to the first difference", () => {
  expect(partsOf(graphOf())).toBeGreaterThan(2 * COUNT);
  expect(partsOf({ ...graph, names: graph.names.slice(1) })).toBe(1);
  const [first, ...others] = graph.names;
  const names = [{ ...first, label: "Another" }, ...others];
  expect(partsOf({ ...graph, names })).toBeLessThan(10);
});
