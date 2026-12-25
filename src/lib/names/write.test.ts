// The names of the nodes that are singled out, over what a choice of names has placed.
import { afterEach, expect, test } from "vitest";
import { recorder, withFonts } from "../../../test/label-stage.ts";
import { Keys, toGraph } from "../graph.ts";
import { Pen } from "../label-pen.ts";
import { resolveStyles } from "../style.ts";
import type { Standing } from "./named.ts";
import { blockOf, spotAt } from "./spots.ts";
import { Writer } from "./write.ts";

withFonts();
afterEach(() => document.body.replaceChildren());

const REST = { pointed: false, spotlit: false, selected: false };
const place = (lines: string[], from: number): Standing => ({
  ...{ side: "right", lines, w: 60, h: 40 },
  ...{ x0: 44, y0: 0, x1: 0, y1: 0, from, ground: false },
});

// A name that stands cut from a zoom of 1 on, and whole, on two even lines, from 4 on
const CLOSER = place(["aaa bbb", "ccc ddd"], 4);
const KEPT = { x: 0, y: 0, spot: { ...CLOSER, short: place(["aaa…"], 1) } };

// The lines that are written at a zoom, of the one node in the middle of the view
function written(zoom: number, state: Partial<typeof REST>, current?: string) {
  const element = document.createElement("div");
  element.style.font = "16px Georgia";
  const canvas = document.createElement("canvas");
  element.append(canvas);
  document.body.append(element);
  const { drawn } = recorder(canvas);
  const pen = new Pen(canvas, element);
  pen.begin({ width: 800, height: 600 });
  const data = { nodes: [{ id: "a", label: "aaa bbb ccc ddd" }], edges: [] };
  const keys = new Keys();
  const places = new Map([["a", { x: 0, y: 0 }]]);
  const graph = toGraph(data, resolveStyles(data, {}), places, keys);
  const sigma = {
    getGraph: () => graph,
    getDimensions: () => ({ width: 800, height: 600 }),
    graphToViewport: () => ({ x: 400, y: 300 }),
    getNodeState: () => ({ ...REST, muted: false, ...state }),
  };
  const writer = new Writer(sigma, pen, {
    way: () => "plain",
    // Wider than a line of those that stand closer up, and room for three words
    text: () => ({
      width: pen.width,
      height: pen.height,
      cut: pen.cut,
      most: 100,
    }),
    share: () => 1,
    letters: () => 1,
    placed: () =>
      new Map([[keys.of("a"), { ...KEPT, label: "aaa bbb ccc ddd" }]]),
    freeFor: () => [],
  });
  writer.write(
    ({ from }) => from <= zoom,
    current === undefined ? undefined : keys.of(current),
  );
  return drawn()
    .filter(({ does }) => does === "fill")
    .map(({ text }) => text);
}

test.each([
  ["hovered", { pointed: true }, undefined],
  ["selected", { selected: true }, undefined],
  ["current", {}, "a"],
])(
  "where a name stands cut, that of the %s node is written whole, on the lines that it has closer up",
  (_, state, current) => {
    expect(written(2, state, current)).toEqual(CLOSER.lines);
    expect(written(8, state, current)).toEqual(CLOSER.lines);
  },
);

test("the same name of a spotlit node is written as it stands, cut until there is room", () => {
  expect(written(2, { spotlit: true })).toEqual(["aaa…"]);
  expect(written(8, { spotlit: true })).toEqual(CLOSER.lines);
});

// A canvas of its own with a pen on it, begun anew for each writing, and what it wrote then
function inked() {
  const element = document.createElement("div");
  element.style.font = "16px Georgia";
  const canvas = document.createElement("canvas");
  element.append(canvas);
  document.body.append(element);
  const { drawn } = recorder(canvas);
  const pen = new Pen(canvas, element);
  // Texts are measured in the font that they are written in
  pen.begin({ width: 800, height: 600 });
  const texts = (writer: Writer) => {
    pen.begin({ width: 800, height: 600 });
    writer.write(() => true, undefined);
    return drawn()
      .filter(({ does }) => does === "fill")
      .map(({ text }) => text);
  };
  return { pen, texts };
}

// Nodes of 10 px along one line through the middle of the view, their names to their right, as far apart as asked. One of
// them may be pointed at
function row(
  labels: readonly string[],
  apart: number,
  way: "plain" | "pills",
  pointed: string,
) {
  const { pen, texts } = inked();
  const nodes = labels.map((label) => ({ id: label, label }));
  const data = { nodes, edges: [] };
  const keys = new Keys();
  const places = new Map(labels.map((id) => [id, { x: 0, y: 0 }]));
  const graph = toGraph(data, resolveStyles(data, {}), places, keys);
  const text = {
    ...{ width: pen.width, height: pen.height, cut: pen.cut },
    most: 200,
  };
  const spotOf = (label: string) => ({
    ...spotAt("right", blockOf([label], text), 10),
    ...{ from: 1, ground: false },
  });
  // All names here are as long as each other
  const wide = spotOf(labels[0]).w;
  labels.forEach((id, i) => {
    graph.setNodeAttribute(keys.of(id), "size", 10);
    graph.setNodeAttribute(keys.of(id), "x", i * (wide + apart));
  });
  const placed = new Map(
    labels.map((label) => [
      keys.of(label),
      { x: 0, y: 0, label, spot: spotOf(label) },
    ]),
  );
  const sigma = {
    getGraph: () => graph,
    getDimensions: () => ({ width: 800, height: 600 }),
    graphToViewport: ({ x, y }: { x: number; y: number }) => ({
      x: 300 + x,
      y: 300 - y,
    }),
    getNodeState: (key: string) => ({
      ...REST,
      muted: false,
      pointed: key === keys.of(pointed),
    }),
  };
  const writer = new Writer(sigma, pen, {
    way: () => way,
    text: () => text,
    share: () => 1,
    letters: () => 1,
    placed: () => placed,
    freeFor: () => [],
  });
  return {
    texts: () => texts(writer),
    rename: (id: string, label: string) =>
      graph.setNodeAttribute(keys.of(id), "label", label),
  };
}

test.each([
  ["plain", ["beside", "picked"]],
  ["pills", ["picked"]],
] as const)(
  "6 px from the name of a node that is pointed at another name stays, but not on a pill, which reaches further (%s)",
  (way, shown) => {
    expect(row(["picked", "beside"], 6, way, "picked").texts()).toEqual(shown);
  },
);

test("a node that is renamed while it is pointed at has its new name, also before names are chosen again", () => {
  const { texts, rename } = row(["before"], 0, "plain", "before");
  expect(texts()).toEqual(["before"]);
  rename("before", "another one");
  expect(texts().join(" ")).toBe("another one");
});
