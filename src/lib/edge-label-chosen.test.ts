// Which of the chosen edges have their labels written, and where each stands among the nodes: at the writer, on a canvas
// that records (test/label-stage.ts). A box is an obstacle of its own sides.
import { expect, test } from "vitest";
import { recorder, withFonts } from "../../test/label-stage.ts";
import { writeEdges } from "./edge-label.ts";
import { Keys, toGraph } from "./graph.ts";
import { Pen } from "./label-pen.ts";
import { resolveStyles } from "./style.ts";

withFonts();

type Spots = Record<string, [number, number]>;

// Places are in pixels of a view of 800 by 600. Edges are written "a>b:label"
function written(
  spots: Spots,
  edges: string,
  given: { hovered?: number; chosen?: string[]; box?: string } = {},
) {
  const data = {
    nodes: Object.keys(spots).map((id) => ({ id, label: "" })),
    edges: edges.split(", ").map((text) => {
      const [, source, target, label] = /(\w+)>(\w+):(.*)/.exec(text)!;
      return { source, target, label };
    }),
  };
  const places = new Map(
    Object.entries(spots).map(([id, [x, y]]) => [id, { x, y }]),
  );
  const graph = toGraph(data, resolveStyles(data, {}), places, new Keys());
  if (given.box)
    graph.findNode((key, { node }) => {
      if (node.id !== given.box) return false;
      graph.setNodeAttribute(key, "box", { w: 200, h: 40 } as never);
      return true;
    });
  const element = document.createElement("div");
  element.style.font = "16px Georgia";
  const canvas = document.createElement("canvas");
  element.append(canvas);
  document.body.append(element);
  const { drawn } = recorder(canvas);
  const pen = new Pen(canvas, element);
  pen.begin({ width: 800, height: 600 });
  const sigma = {
    getGraph: () => graph,
    getDimensions: () => ({ width: 800, height: 600 }),
    graphToViewport: (place: { x: number; y: number }) => place,
    getNodeState: () => ({}),
    getEdgeState: (key: string) => ({ isHovered: key === `${given.hovered}` }),
  };
  const chosen = given.chosen ?? graph.edges().sort();
  writeEdges(sigma as never, pen, 0.5, chosen);
  return drawn()
    .filter(({ does }) => does === "fill")
    .map(({ text, x, y, width }) => ({ text, x: x + width / 2, y }));
}

const texts = (...given: Parameters<typeof written>) =>
  written(...given).map(({ text }) => text);

test.each<[string, [number, number], string[]]>([
  ["in view", [400, 300], ["itself"]],
  ["out of view", [-900, 300], []],
])(
  "a chosen line from a node to itself, whose loop is %s, has its label there or none",
  (_, place, labels) => {
    expect(texts({ a: place }, "a>a:itself")).toEqual(labels);
  },
);

const OUT: Spots = { a: [-500, 100], b: [-500, 500] };

test("a chosen line that is nowhere in view has no label", () => {
  expect(texts(OUT, "a>b:unseen")).toEqual([]);
});

test("the hovered line has its label in view, beside the middle of the line that is not", () => {
  const [label] = written(OUT, "a>b:unseen", { hovered: 0 });
  expect(label.text).toBe("unseen");
  expect(label.x).toBeGreaterThan(0);
  expect(label.y).toBeCloseTo(300, 0);
});

test("the labels of lines on top of each other stand side by side along them", () => {
  const spots: Spots = {
    ...{ a: [100, 300], b: [700, 300] },
    ...{ c: [100, 301], d: [700, 301] },
  };
  const [first, second] = written(spots, "a>b:first, c>d:second");
  // They are 50 and 58 px wide
  expect(Math.abs(first.x - second.x)).toBeGreaterThan(54);
});

test.each<[string, Spots]>([
  [
    "a line of letters apart, one under the other",
    { a: [100, 300], b: [700, 300], c: [100, 340], d: [700, 340] },
  ],
  [
    "side by side",
    { a: [0, 300], b: [200, 300], c: [500, 300], d: [700, 300] },
  ],
])("labels that are %s both stand in the middle of their lines", (_, spots) => {
  const all = written(spots, "a>b:first, c>d:second");
  const middleOf = (from: string, to: string) =>
    (spots[from][0] + spots[to][0]) / 2;
  expect(all.map(({ text }) => text)).toEqual(["first", "second"]);
  expect(all.map(({ x }) => x)).toEqual([
    middleOf("a", "b"),
    middleOf("c", "d"),
  ]);
});

test("a label stays off a box, by the sides that the box has at the moment", () => {
  const spots: Spots = { a: [100, 300], b: [700, 300], box: [400, 300] };
  const [label] = written(spots, "a>b:part of", { box: "box" });
  // Half its size, 100 px wide; the label is 66 px: the nearest place beside it is three tenths along the line
  expect(label.x).toBeCloseTo(280, 6);
});

test("a chosen line that the drawing has no longer does not stop the others", () => {
  const spots: Spots = { a: [100, 300], b: [700, 300] };
  expect(texts(spots, "a>b:still", { chosen: ["7", "0"] })).toEqual(["still"]);
});
