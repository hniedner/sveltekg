// How a force layout is turned and stretched to be seen: it says how near the nodes are to each other, not which way is up.
import type { GraphData } from "../data.ts";
import type { Place, Places } from "./place.ts";
import { viewOf, type Seen } from "./seen.js";

/** First turned about 0, 0, then stretched */
export interface Frame {
  readonly turn: number;
  readonly wide: number;
  readonly high: number;
}

// Of all edges, taken as steps of one length: from so much of one direction in them on, that is up
const LEANS = 0.35;
const TURNS = 18;
const ALL_TURNS = Array.from(
  { length: TURNS },
  (_, i) => (i * Math.PI) / TURNS,
);
// Names are wide: the whole may be stretched so many times
const MOST_WIDE = 1.7;
// Up to so many nodes all names can be read where all is seen, for which the whole is so high in pixels
const FEW = 80;
const HIGH = 600;
// So many nodes fill it, fewer take less of it
const FILLING = 25;
// The best length of an edge, at most and as a share of the side of the square that a node has of the view
const [LONG, SHARE] = [120, 0.625];
const BESIDE = 240;

/** As the forces have it */
export const PLAIN: Frame = { turn: 0, wide: 1, high: 1 };

export const isFew = (count: number) => count <= FEW;

export function longIn(count: number, seen: Seen): number {
  const { width, height } = viewOf(seen);
  return Math.min(LONG, SHARE * Math.sqrt((width * height) / count));
}

export const framed = (
  { x, y }: Place,
  { turn, wide, high }: Frame,
): Place => ({
  x: wide * (x * Math.cos(turn) - y * Math.sin(turn)),
  y: high * (x * Math.sin(turn) + y * Math.cos(turn)),
});

/** Back to where it stood before */
export function unframed({ x, y }: Place, { turn, wide, high }: Frame): Place {
  const [a, b] = [x / wide, y / high];
  return {
    x: a * Math.cos(turn) + b * Math.sin(turn),
    y: b * Math.cos(turn) - a * Math.sin(turn),
  };
}

function sidesOf(places: readonly Place[], turn: number): [number, number] {
  const all = places.map((place) => framed(place, { turn, wide: 1, high: 1 }));
  const long = (values: number[]) =>
    values.reduce((a, b) => Math.max(a, b)) -
    values.reduce((a, b) => Math.min(a, b));
  return [long(all.map(({ x }) => x)), long(all.map(({ y }) => y))];
}

// The turn that has the edges lead upwards, if most lead one way; none for 0 is no harm, which is among all turns
function upright({ edges }: GraphData, places: Places): number | undefined {
  const sum = { x: 0, y: 0 };
  for (const { source, target } of edges) {
    const [a, b] = [places.get(source)!, places.get(target)!];
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    sum.x += (b.x - a.x) / long;
    sum.y += (b.y - a.y) / long;
  }
  return Math.hypot(sum.x, sum.y) > LEANS * edges.length
    ? Math.PI / 2 - Math.atan2(sum.y, sum.x)
    : undefined;
}

interface Lying {
  readonly turn: number;
  readonly wide: number;
  readonly high: number;
}

const between = (least: number, value: number, most: number) =>
  Math.max(least, Math.min(most, value));

// Of a few turns the one in which the whole is seen largest in this shape
function largest(places: readonly Place[], shape: number, turns: number[]) {
  const sizeOf = ({ wide, high }: Lying) =>
    Math.min(shape / (wide || 1), 1 / (high || 1));
  return turns
    .map((turn): Lying => {
      const [wide, high] = sidesOf(places, turn);
      return { turn, wide, high };
    })
    .reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a));
}

/** The frame in which these places are seen largest; there are several */
export function frameOf(data: GraphData, places: Places, seen: Seen): Frame {
  const all = [...places.values()];
  const isAllRead = isFew(all.length);
  const sides = viewOf(seen);
  const view = sides.width / sides.height;
  // Beside the outermost nodes stand their names
  const names = isAllRead ? Math.min(BESIDE / HIGH, view / 2) : 0;
  const shape = view - names;
  const up = upright(data, places);
  const { turn, wide, high } = largest(all, shape, up ? [up] : ALL_TURNS);
  const by = between(1 / MOST_WIDE, (shape * high) / (wide || 1), MOST_WIDE);
  const room = HIGH * Math.min(1, Math.sqrt(all.length / FILLING));
  const fills = room / Math.max(high, (wide * by) / shape, 1);
  // A large graph keeps the distances it needs
  const scale = isAllRead ? fills : Math.max(1, fills);
  return {
    turn,
    wide: scale * Math.max(1, by),
    high: scale * Math.max(1, 1 / by),
  };
}
