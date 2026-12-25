// The names of the nodes that are singled out, over what a choice of names has placed.
import { afterEach, expect, test } from "vitest";
import { recorder, withFonts } from "../../../test/label-stage.ts";
import { Keys, toGraph } from "../graph.ts";
import { Pen } from "../label-pen.ts";
import { resolveStyles } from "../style.ts";
import type { Standing } from "./named.ts";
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
