// The drawn graph when its data change and the ground under it is another one.
import { expect, test } from "vitest";
import { graph } from "../../test/graphs.ts";
import type { GraphData } from "./data.ts";
import { dressed } from "./dress.ts";
import { Keys } from "./graph.ts";
import type { RunOf } from "./layout/drawn.ts";
import type { Places } from "./layout/place.ts";
import { resolveStyles } from "./style.ts";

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
