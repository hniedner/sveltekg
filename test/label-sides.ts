// Where the labels of the stage (label-stage.ts) stand about their nodes, and what lies under them.
import type { GraphData } from "../src/lib/data.ts";
import type { Place, Places } from "../src/lib/layout/place.ts";
import { SIZE, stage } from "./label-stage.ts";

type Stage = ReturnType<typeof stage>;

// Between a node and its label, and how high a line of the stage's font is, in pixels
const GAP = 4;
export const LINE = 1.2 * 16;

/** Pixels to a unit from a quarter of the whole graph's to the closest view, by 5 % each time */
export const ZOOMS = Array.from({ length: 90 }, (_, i) => 1.05 ** i / 4);

/** From a node to another one: so many units to the right and so many up */
export type Way = readonly [right: number, up: number];

/** A node, "hub", with a neighbour without a label at the end of each way. An edge leads there, or from there */
export function star(ways: readonly Way[], isIncoming = false, label = "hub") {
  const ends = ways.map((_, i) => `n${i}`);
  const data: GraphData = {
    nodes: [{ id: "hub", label }, ...ends.map((id) => ({ id, label: "" }))],
    edges: ends.map((id) =>
      isIncoming
        ? { source: id, target: "hub" }
        : { source: "hub", target: id },
    ),
  };
  const places: Places = new Map([
    ["hub", { x: 0, y: 0 }],
    ...ways.map(([x, y], i) => [ends[i], { x, y }] as const),
  ]);
  return { data, places };
}

/** The labels as they are drawn: their boxes on the screen, and whether something of the surface's colour is under each */
export function boxes({ look }: Stage) {
  const drawn = look();
  const plates = drawn.filter(({ does }) => does === "plate");
  return drawn
    .filter(({ does }) => does === "fill")
    .map(({ text, x, y, width }) => {
      const box = {
        left: x,
        right: x + width,
        top: y - LINE / 2,
        bottom: y + LINE / 2,
      };
      const hasGround = plates.some(
        (plate) =>
          plate.x <= box.left &&
          plate.x + plate.width >= box.right &&
          plate.y <= box.top + 0.01 &&
          plate.y + plate.height >= box.bottom - 0.01,
      );
      return { text, ...box, hasGround };
    });
}
export type Box = ReturnType<typeof boxes>[number];

/** "right", "below" or "above", to the hundredth of a pixel, or how far from its node the label is elsewhere */
export function sideOf(box: Box, node: Place, size = SIZE): string {
  const is = (a: number, b: number) => Math.abs(a - b) < 0.01;
  const across = (box.left + box.right) / 2 - node.x;
  const down = (box.top + box.bottom) / 2 - node.y;
  if (is(box.left, node.x + size + GAP) && is(down, 0)) return "right";
  if (is(across, 0) && is(box.top, node.y + size + GAP)) return "below";
  if (is(across, 0) && is(box.bottom, node.y - size - GAP)) return "above";
  return `its middle ${across} px right of the node and ${down} px below`;
}

/** The side of a node's label, the last that is drawn, and whether it is on a ground */
export function standing(on: Stage, id = "hub", size = SIZE): string {
  const box = boxes(on).at(-1);
  if (!box) return "no label";
  const side = sideOf(box, on.spot(id), size);
  return box.hasGround ? `${side}, on a ground` : side;
}

/** Whether a straight line from one place to another runs through a box */
export function crosses(from: Place, to: Place, box: Box): boolean {
  let [first, last] = [0, 1];
  for (const [start, by, low, high] of [
    [from.x, to.x - from.x, box.left, box.right],
    [from.y, to.y - from.y, box.top, box.bottom],
  ]) {
    if (by === 0) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const ends = [(low - start) / by, (high - start) / by];
    first = Math.max(first, Math.min(...ends));
    last = Math.min(last, Math.max(...ends));
  }
  return first < last - 1e-9;
}
