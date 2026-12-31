// The whole name of a box in which it is cut, written off the box for as long as the box is singled out.
import { afterEach, expect, test } from "vitest";
import { recorder, withFonts } from "../../../test/label-stage.ts";
import { Box } from "../box/box.ts";
import { TOOLS } from "../box/tools.ts";
import { Keys, toGraph } from "../graph.ts";
import { Pen } from "../label-pen.ts";
import type { LabelWay } from "../label-way.ts";
import { resolveStyles } from "../style.ts";
import { blockOf, spotAt, type Text } from "./spots.ts";
import { Writer } from "./write.ts";

withFonts();
afterEach(() => document.body.replaceChildren());

const REST = { pointed: false, spotlit: false, selected: false, muted: false };

interface Given {
  readonly name?: string;
  readonly isCut?: boolean;
  /** Of its middle, in a view of 800 by 600 */
  readonly at?: { x: number; y: number };
  readonly way?: LabelWay;
  /** A node that is a dot, named to its right, so far right and up from the box */
  readonly dot?: { x: number; y: number };
}

// Where the name of the dot stands at rest
const dotAt = (text: Omit<Text, "most">) => {
  const all = { ...text, most: 4000 };
  const spot = spotAt("right", blockOf(["dot"], all), 10);
  return {
    x: 0,
    y: 0,
    label: "dot",
    spot: { ...spot, from: 1, ground: false },
  };
};

// What is painted for one selected node that is a box of 88 by 30 px, with "a name…" in it
function painted(given: Given = {}) {
  const { name = "a name that is long", isCut = true } = given;
  const { at = { x: 400, y: 300 }, way = "plain" } = given;
  const element = document.createElement("div");
  element.style.font = "16px Georgia";
  const canvas = document.createElement("canvas");
  element.append(canvas);
  document.body.append(element);
  const { drawn } = recorder(canvas);
  const pen = new Pen(canvas, element);
  pen.begin({ width: 800, height: 600 });
  const nodes = [{ id: "a", label: name }];
  if (given.dot) nodes.push({ id: "d", label: "dot" });
  const data = { nodes, edges: [] };
  const keys = new Keys();
  const places = new Map(nodes.map(({ id }) => [id, { x: 0, y: 0 }]));
  const graph = toGraph(data, resolveStyles(data, {}), places, keys);
  const lines = { lines: ["abcdef"], isCut };
  const width = (text: string) => 10 * text.length;
  const box = new Box(TOOLS, lines, undefined, width, 12);
  graph.setNodeAttribute(keys.of("a"), "box", box);
  graph.setNodeAttribute(keys.of("a"), "label", "a name…");
  if (given.dot) graph.mergeNodeAttributes(keys.of("d"), given.dot);
  const sigma = {
    getGraph: () => graph,
    getDimensions: () => ({ width: 800, height: 600 }),
    graphToViewport: ({ x, y }: { x: number; y: number }) => ({
      x: at.x + x,
      y: at.y - y,
    }),
    getNodeState: (key: string) => ({
      ...REST,
      selected: key === keys.of("a"),
    }),
  };
  const text = { width: pen.width, height: pen.height, cut: pen.cut };
  const writer = new Writer(sigma, pen, {
    way: () => way,
    text: () => ({ ...text, most: 4000 }),
    share: () => 1,
    letters: () => 1,
    placed: () => new Map(given.dot ? [[keys.of("d"), dotAt(text)]] : []),
    freeFor: () => [],
  });
  writer.write(() => true, undefined);
  return drawn();
}

const texts = (given?: Given) =>
  painted(given)
    .filter(({ does }) => does === "fill")
    .map(({ text }) => text);

test("a name that is cut in its box is written whole over it, on a ground", () => {
  const all = painted();
  const [name] = all.filter(({ does }) => does === "fill");
  expect(name.text).toBe("a name that is long");
  expect(name.y).toBeLessThan(300 - 15);
  expect(all.map(({ does }) => does)).toContain("plate");
  expect(all.map(({ does }) => does)).not.toContain("border");
});

test("with pills the whole name of a box stands on a pill", () => {
  const does = painted({ way: "pills" }).map((ink) => ink.does);
  expect(does).toContain("border");
});

test("a name that stands whole in its box is not written a second time", () => {
  expect(texts({ isCut: false })).toEqual([]);
});

test("the name of a dot gives way to the whole name of a box, and stays beside it", () => {
  const written = (y: number) => texts({ dot: { x: -60, y } });
  // The whole name stands about 27 px over the middle of its box
  expect(written(27)).toEqual(["a name that is long"]);
  expect(written(90)).toEqual(["dot", "a name that is long"]);
});

test.each([
  ["just beside the view, which a part of it is in", -40, 300, true],
  ["just below the view, which a part of it is in", 400, 610, true],
  ["out of view", -200, 300, false],
])("of a box %s the name is written or not", (_, x, y, isWritten) => {
  expect(texts({ at: { x, y } }).length > 0).toBe(isWritten);
});

test.each([
  ["a word too long to be broken into lines", "x".repeat(200), ["a name…"]],
  ["many words that are as long", "word ".repeat(40).trim(), undefined],
])("of %s the box says what can be written", (_, name, written) => {
  const shown = texts({ name }).join(" ");
  expect(shown).toBe(written?.join(" ") ?? name);
});
