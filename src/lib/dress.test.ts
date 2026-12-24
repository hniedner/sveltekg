// The drawn graph while its nodes move, its data change and the ground under it is another one.
import { expect, test } from "vitest";
import { graph } from "../../test/graphs.ts";
import type { GraphData } from "./data.ts";
import { dressed } from "./dress.ts";
import { pointsOf } from "./edge-line.ts";
import { Keys, putNode } from "./graph.ts";
import type { RunOf } from "./layout/drawn.ts";
import type { Places } from "./layout/place.ts";
import { ofEdge, ofNode } from "./state-fields.ts";
import { resolveStyles } from "./style.ts";
import type { GraphStyle } from "./types.ts";

const DARK = "rgb(17, 24, 39)";
// As a layout with ranks says it: the edge to the parent, straight at both ends
const runOf: RunOf = () => ({
  isMain: true,
  line: { along: "y", from: 0.3, to: 0.7 },
});
const placed = (...places: [id: string, x: number, y: number][]): Places =>
  new Map(places.map(([id, x, y]) => [id, { x, y }]));

function setup() {
  const container = document.createElement("div");
  document.body.append(container);
  const keys = new Keys();
  const dress = dressed(container, keys, () => 1);
  const show = (data: GraphData, places: Places, size?: number) =>
    dress.make(data, styled(data, size), places, runOf);
  const colours = () => dress.graph().mapEdges((_, { color }) => color);
  return {
    dress,
    keys,
    show,
    colours,
    onGround: (colour: string) =>
      container.style.setProperty("background-color", colour),
  };
}
const styled = (data: GraphData, size = 10) =>
  resolveStyles(data, { graphStyle: { node: { size } } });

const TWICE = graph("child parent", "child>parent:is_a child>parent:part_of");

// How far from the straight way between its ends each edge leads at most, at the side
function besideOf({ graph: drawn }: ReturnType<typeof setup>["dress"]) {
  const all = drawn();
  return all.mapEdges((_, edge, _s, _t, from, to) => {
    const points = pointsOf(from, to, edge);
    const xs = points.filter((_, i) => i % 2 === 0);
    return Math.max(...xs.map((x) => Math.abs(x - from.x)));
  });
}

test.each([
  ["a new node starts on its neighbour's place and glides away", 0],
  ["a new node starts close to its neighbour", 0.01],
])(
  "%s: two edges between them stay a few units apart all the way",
  (_, start) => {
    const { dress, show } = setup();
    show(TWICE, placed(["child", 0, start], ["parent", 0, 0]));
    for (const y of [1, 40, 100, 300]) {
      dress.place(placed(["child", 0, y], ["parent", 0, 0]), undefined);
      const beside = besideOf(dress);
      expect(Math.max(...beside)).toBeLessThan(5);
      expect(Math.max(...beside)).toBeGreaterThan(1);
    }
  },
);

test("a node is dragged: two edges between it and another stay as far apart as they were", () => {
  const { dress, keys, show } = setup();
  show(TWICE, placed(["child", 0, 20], ["parent", 0, 0]));
  const before = besideOf(dress);
  putNode(dress.graph(), keys.of("child"), { x: 0, y: 500 });
  besideOf(dress).forEach((away, i) => expect(away).toBeCloseTo(before[i]));
});

const LARGE = graph("a b c", "b>a:is_a c>a:is_a");
const SMALL = graph("a b", "b>a:is_a");
const PLACES = placed(["a", 0, 0], ["b", 0, 100], ["c", 50, 100]);

test("a dark ground comes with a smaller graph: that is drawn, its lines light", () => {
  const { show, colours, onGround, dress } = setup();
  show(LARGE, PLACES);
  const [onLight] = colours();
  onGround(DARK);
  show(SMALL, PLACES);
  expect(dress.graph().order).toBe(2);
  expect(colours()).toHaveLength(1);
  expect(colours()[0]).not.toBe(onLight);
});

test("a dark ground comes with other sizes of the nodes: it is told that these are others", () => {
  const { show, colours, onGround, dress } = setup();
  show(LARGE, PLACES, 10);
  const [onLight] = colours();
  onGround(DARK);
  expect(dress.again(styled(LARGE, 20))).toBe(true);
  expect(colours()[0]).not.toBe(onLight);
  expect(dress.again(styled(LARGE, 20))).toBe(false);
});

// Round to the left of all between its ends, by 0.3 of its height of 200: its outer edge is at 40
const roundOf: RunOf = () => ({ isMain: false, line: { round: 0.3 } });
const ROUND = placed(["b", 100, 0], ["a", 80, -200]);

function cornersTo(x: number, y = -200) {
  const { dress, keys } = setup();
  dress.make(SMALL, styled(SMALL), ROUND, roundOf);
  putNode(dress.graph(), keys.of("a"), { x, y });
  const [corners] = dress
    .graph()
    .mapEdges((_, edge, _s, _t, from, to) => pointsOf(from, to, edge));
  const [sourceX, , outX, outY, alongX, alongY, endX, endY] = corners;
  return { sourceX, outX, outY, alongX, alongY, endX, endY };
}

test.each([80, 60, 50])(
  "a line that goes round to %d has its outer edge where the layout says, however near lines are to each other",
  (x) => {
    const { outX, alongX, endX } = cornersTo(x);
    expect(outX).toBeCloseTo(40);
    expect(alongX).toBeCloseTo(40);
    expect(endX).toBe(x);
  },
);

test.each([45, 40, 0, -500])(
  "the target of a line that goes round is dragged to %d, to its outer edge or beyond: the line still comes to it from the left",
  (x) => {
    const { outX, alongX, alongY, endX, endY } = cornersTo(x);
    expect([endX, endY]).toEqual([x, -200]);
    expect(alongX).toBeCloseTo(outX);
    expect(alongY).toBe(-200);
    // Further than the radius of a node, without a leap from where it was
    expect(x - alongX).toBeGreaterThan(10);
    expect(x - alongX).toBeLessThan(27);
  },
);

test("while the target of a line that goes round is dragged on, the line leaps nowhere", () => {
  const edges = Array.from({ length: 60 }, (_, i) => cornersTo(80 - i).alongX);
  edges.slice(1).forEach((x, i) => {
    expect(Math.abs(x - edges[i])).toBeLessThan(3);
  });
});

test("the target of a line that goes round is dragged beside its source: the line has an end", () => {
  const corners = Object.values(cornersTo(-50, 0));
  expect(corners.every(Number.isFinite)).toBe(true);
});

// The line of the hovered edge and the ring of the hovered node
const HOVERED = {
  isHovered: true,
  pointed: true,
  selected: false,
  spotlit: false,
  muted: false,
};
const hoveredIn = ({ dress }: ReturnType<typeof setup>) => [
  ...dress.graph().mapEdges((_, edge) => ofEdge("color")(edge, HOVERED)),
  ofNode("borderColor")(dress.graph().getNodeAttributes("0"), HOVERED),
];
// Of 255: how light it is, by the usual weights of the channels
function lightness(colour: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) =>
    parseInt(colour.slice(at, at + 2), 16),
  );
  return 0.299 * red + 0.587 * green + 0.114 * blue;
}

test("what is hovered is dark on a light ground and light on a dark one", () => {
  const it = setup();
  it.show(SMALL, PLACES);
  const onLight = hoveredIn(it).map(lightness);
  expect(Math.max(...onLight)).toBeLessThan(60);
  // Another ground comes while the graph is shown, and another graph on that ground
  it.onGround(DARK);
  it.dress.sight();
  expect(Math.min(...hoveredIn(it).map(lightness))).toBeGreaterThan(200);
  it.show(LARGE, PLACES);
  expect(Math.min(...hoveredIn(it).map(lightness))).toBeGreaterThan(200);
});

test("what is muted steps back on a light ground and on a dark one", () => {
  const MUTED = { ...HOVERED, isHovered: false, pointed: false, muted: true };
  const mutedIn = ({ dress }: ReturnType<typeof setup>) => [
    ...dress.graph().mapEdges((_, edge) => ofEdge("color")(edge, MUTED)),
    ofNode("color")(dress.graph().getNodeAttributes("0"), MUTED),
  ];
  const it = setup();
  it.show(SMALL, PLACES);
  expect(Math.min(...mutedIn(it).map(lightness))).toBeGreaterThan(200);
  it.onGround(DARK);
  it.dress.sight();
  expect(Math.max(...mutedIn(it).map(lightness))).toBeLessThan(90);
});

test("the application's own colours of what is hovered stay on any ground", () => {
  const it = setup();
  const graphStyle: GraphStyle = {
    states: {
      node: { hovered: { borderColor: "#123456" } },
      edge: { hovered: { color: "#654321" } },
    },
  };
  const styles = resolveStyles(SMALL, { graphStyle });
  it.dress.make(SMALL, styles, PLACES, runOf);
  expect(hoveredIn(it)).toEqual(["#654321", "#123456"]);
  it.onGround(DARK);
  it.dress.sight();
  expect(hoveredIn(it)).toEqual(["#654321", "#123456"]);
});

test("a style that cannot be used for what is hovered is told once", () => {
  const states = { edge: { hovered: { color: "no colour" } } };
  const { issues } = resolveStyles(SMALL, { graphStyle: { states } });
  expect(issues).toHaveLength(1);
});
