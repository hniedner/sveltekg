// A graph with boxes as its layout places it, and what of its lines and boxes a reader would stumble over: reckoned from
// the places, the sizes and the lines that the drawing has, at 1:1.
import { roomOf } from "../src/lib/box/room.ts";
import { Sizer } from "../src/lib/box/sizer.ts";
import { boxStyles } from "../src/lib/box/styles.ts";
import { TOOLS } from "../src/lib/box/tools.ts";
import type { GraphData } from "../src/lib/data.ts";
import { pointsOf } from "../src/lib/edge-line.ts";
import { toGraph, type DrawnEdge } from "../src/lib/graph.ts";
import { boxAt, passes, type Box } from "../src/lib/layout/boxes.ts";
import type { Place } from "../src/lib/layout/place.ts";
import { Positions } from "../src/lib/layout/positions.ts";
import { resolveStyles } from "../src/lib/style.ts";
import type {
  EdgeStyle,
  GraphEdge,
  GraphStyle,
  LayoutFunction,
  LayoutOptions,
  SomeOf,
} from "../src/lib/types.ts";

// The letters of an ordinary font, on the average
const FONT = 14;
const LINE = 1.2 * FONT;
const width = (text: string) => 0.55 * FONT * text.length;

export interface Scene {
  readonly data: GraphData;
  readonly graphStyle: GraphStyle;
  readonly edgeStyle?: ((edge: GraphEdge) => SomeOf<EdgeStyle>) | undefined;
  readonly options: LayoutOptions;
  /** `hierarchy` where nothing is said */
  readonly layout?: LayoutFunction | "hierarchy" | "force" | "radial" | "grid";
  readonly view: { readonly width: number; readonly height: number };
}

const measured = ({ data, graphStyle, view }: Scene) => {
  const boxes = boxStyles({ graphStyle }, data);
  const ruler = { width, height: LINE, font: FONT };
  const sized = new Sizer(TOOLS).measure(data, boxes, ruler);
  return { sized, room: roomOf(data, boxes, view, sized) };
};

/** What the component does at each change; `positions` are those of before, for a graph that changes */
export function laid(scene: Scene, positions = new Positions()) {
  const { data, graphStyle, edgeStyle, options, view } = scene;
  const { sized, room } = measured(scene);
  positions.seen = () => ({
    ...{ width, line: LINE, view },
    boxes: room.boxes,
  });
  positions.requests.room = room;
  const { fit } = positions.update(data, scene.layout ?? "hierarchy", options);
  positions.settle(true);
  const places = new Map(positions.follow());
  const styles = { ...resolveStyles(data, { graphStyle, edgeStyle }), sized };
  const graph = toGraph(data, styles, places, undefined, {
    runOf: positions.runOf,
    sight: { ground: "light", share: 1 },
  });
  const boxOf = (id: string): Box => {
    const { x, y } = places.get(id)!;
    const { width: w, height: h } = room.sizeOf(id);
    return boxAt(x, y, [w / 2, w / 2, h / 2, h / 2]);
  };
  const boxes = new Map(data.nodes.map(({ id }) => [id, boxOf(id)]));
  const lines = graph.mapEdges((_, edge, _from, _to, from, to) => {
    const points = pointsOf(from, to, edge);
    const through = Array.from({ length: points.length / 2 }, (_, i) => ({
      x: points[2 * i],
      y: points[2 * i + 1],
    }));
    return { edge, from: from.node.id, to: to.node.id, through };
  });
  return { positions, places, boxes, lines, fit, graph, sized };
}

export type Laid = ReturnType<typeof laid>;

/** Each line that runs behind a box which it does not join, and the box */
export const behind = ({ boxes, lines }: Laid): string[] =>
  lines.flatMap(({ from, to, through }) =>
    [...boxes]
      .filter(
        ([id, box]) =>
          id !== from &&
          id !== to &&
          through.slice(1).some((next, i) => passes(through[i], next, box)),
      )
      .map(([id]) => `${from} > ${to} behind ${id}`),
  );

/** The boxes that are nearer to each other than so many pixels */
export function near({ boxes }: Laid, least: number): string[] {
  const all = [...boxes];
  return all.flatMap(([id, a], i) =>
    all
      .slice(i + 1)
      .filter(
        ([, b]) =>
          Math.max(a.left, b.left) - Math.min(a.right, b.right) < least &&
          Math.max(a.low, b.low) - Math.min(a.high, b.high) < least,
      )
      .map(([other]) => `${id} at ${other}`),
  );
}

// Where a line leaves the box that it begins in
function wayOut(through: readonly Place[], { left, right, low, high }: Box) {
  const isIn = ({ x, y }: Place) =>
    x > left && x < right && y > low && y < high;
  const next = through.findIndex((place) => !isIn(place));
  // The other end is in it too
  if (next < 0) return "elsewhere";
  const [a, b] = [through[next - 1], through[next]];
  const share = Math.min(
    ...[
      [(left - a.x) / (b.x - a.x), b.x < a.x],
      [(right - a.x) / (b.x - a.x), b.x > a.x],
      [(low - a.y) / (b.y - a.y), b.y < a.y],
      [(high - a.y) / (b.y - a.y), b.y > a.y],
    ].flatMap(([at, is]) => (is ? [at as number] : [])),
  );
  const x = a.x + (b.x - a.x) * share;
  const y = a.y + (b.y - a.y) * share;
  const middle = (low + high) / 2;
  const isBeside = Math.min(Math.abs(x - left), Math.abs(x - right)) < 0.5;
  const side = Math.abs(x - left) < 0.5 ? "left" : "right";
  return isBeside && Math.abs(y - middle) < 0.5 ? side : "elsewhere";
}

/** At which side of its two boxes each line is, by its ends; "elsewhere" but for the middle of the left or right side */
export const sides = ({ boxes, lines }: Laid): string[] =>
  lines.map(({ from, to, through }) => {
    const out = wayOut(through, boxes.get(from)!);
    const into = wayOut([...through].reverse(), boxes.get(to)!);
    return `${out} > ${into}`;
  });

// How much of the end of a line the drawing goes along evenly, as it has to under the head of an arrow (path-one.ts)
const evenIn = ({ ranks }: DrawnEdge) =>
  ranks && Math.min(1 - ranks.to, Math.max(0.4, ranks.even ?? 0));

/** How many pixels of a line run straight into the box that it leads to, and can hold the head of its arrow */
export const headroom = ({ boxes, places, lines }: Laid): number[] =>
  lines.map(({ edge, from, to, through }) => {
    const [box, at, start] = [
      boxes.get(to)!,
      places.get(to)!,
      places.get(from)!,
    ];
    const half = (box.right - box.left) / 2;
    const run = Math.abs(at.x - start.x);
    const last = through[through.length - 2];
    const even = evenIn(edge);
    return even === undefined
      ? Math.abs(at.x - last.x) - half
      : even * run - half;
  });

/** Nodes under the same one that do not stand in the order of the data, from the top down */
export function outOfOrder({ places, positions }: Laid, { nodes }: GraphData) {
  const { parents } = positions.drawn!;
  const last = new Map<string | undefined, number>();
  return nodes.flatMap(({ id }) => {
    const [parent, { y }] = [parents!.get(id), places.get(id)!];
    const isLate = y >= (last.get(parent) ?? Infinity);
    last.set(parent, y);
    return isLate ? [id] : [];
  });
}

/** How much room all the boxes take */
export function extent({ boxes }: Laid) {
  const all = [...boxes.values()];
  const of = (pick: (box: Box) => number) => all.map(pick);
  return {
    width:
      Math.max(...of(({ right }) => right)) -
      Math.min(...of(({ left }) => left)),
    height:
      Math.max(...of(({ high }) => high)) - Math.min(...of(({ low }) => low)),
  };
}
