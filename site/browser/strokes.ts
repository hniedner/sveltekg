// The strokes on the lines of the page about marks, read from two pictures of the same view: one without marks and one
// with them. What differs is the strokes, however they are drawn.
import type { Picture, Rgb, Spot } from "./page.ts";
import {
  LARGE,
  lineOf,
  LINES,
  MARKERS,
  NAMES,
  RADIUS,
  type Name,
} from "../../test/marked-lines.ts";

export type Seen = Pick<Picture, "width" | "height" | "at"> & {
  /** Where the places of the layout are, if its nodes no longer tell */
  readonly places?: (spot: readonly [number, number]) => Spot;
};
type Pair = readonly [bare: Seen, marked: Seen];

/** Of a picture with so many pixels to one of the page, one of each */
export const seenAt = (shown: Seen, times: number): Seen => ({
  width: Math.floor(shown.width / times),
  height: Math.floor(shown.height / times),
  at: (x, y) => shown.at(x * times, y * times),
});

export const rgbOf = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const by = (a: Rgb, b: Rgb) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const isLike = (a: Rgb, b: Rgb) => by(a, b) <= 24;
const GREY: Rgb = [128, 128, 128];

// Without the outermost pixels, where a screenshot may have the page beside the drawing
const EDGE = 3;
function spotsWhere(
  { width, height }: Seen,
  passes: (x: number, y: number) => boolean,
  near?: Spot,
  reach = Infinity,
): Spot[] {
  const range = (middle: number, most: number) => {
    const from = Math.max(EDGE, Math.ceil(middle - reach));
    const to = Math.min(most - EDGE - 1, Math.floor(middle + reach));
    return Array.from(
      { length: Math.max(0, to - from + 1) },
      (_, i) => from + i,
    );
  };
  const columns = range(near?.x ?? 0, width);
  return range(near?.y ?? 0, height).flatMap((y) =>
    columns.filter((x) => passes(x, y)).map((x) => ({ x, y })),
  );
}

const mean = (all: readonly number[]) =>
  all.reduce((sum, one) => sum + one, 0) / all.length;
const middleOf = (all: readonly Spot[]): Spot => ({
  x: mean(all.map(({ x }) => x)),
  y: mean(all.map(({ y }) => y)),
});

/** Where a place of the page's layout is in a picture, by the two nodes with colours of their own */
export function placesIn(shown: Seen) {
  if (shown.places) return shown.places;
  const [left, right] = [MARKERS.left, MARKERS.right].map(({ at, color }) => {
    const all = spotsWhere(shown, (x, y) =>
      isLike(shown.at(x, y), rgbOf(color)),
    );
    return all.length > 0 ? { ...middleOf(all), of: at } : undefined;
  });
  if (!left || !right) return undefined;
  const scale = (right.x - left.x) / (right.of[0] - left.of[0]);
  return ([x, y]: readonly [number, number]): Spot => ({
    x: left.x + (x - left.of[0]) * scale,
    y: left.y + (y - left.of[1]) * scale,
  });
}

// Where the node near this place is
function nodeNear({ at, ...shown }: Seen, near: Spot): Spot {
  const all = spotsWhere(
    { at, ...shown },
    (x, y) => isLike(at(x, y), GREY),
    near,
    5,
  );
  return all.length > 0 ? middleOf(all) : near;
}

/** The pixels that the marks change */
export const changedIn = ([bare, marked]: Pair): Spot[] =>
  spotsWhere(bare, (x, y) => by(bare.at(x, y), marked.at(x, y)) > 40);

const radiusOf = (name: Name) => (lineOf(name).width > 4 ? LARGE : RADIUS);

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
// How far a place is from the straight line between two others
function awayFrom(spot: Spot, from: Spot, to: Spot): number {
  const long = distance(from, to) ** 2;
  const share = long
    ? ((spot.x - from.x) * (to.x - from.x) +
        (spot.y - from.y) * (to.y - from.y)) /
      long
    : 0;
  const part = Math.min(1, Math.max(0, share));
  return distance(spot, {
    x: from.x + part * (to.x - from.x),
    y: from.y + part * (to.y - from.y),
  });
}

/** The pixels that the marks change, by the line that is nearest. `moved`: ends of lines that are elsewhere */
export function strokesByLine(
  pair: Pair,
  moved: Partial<Record<Name, Spot>> = {},
): Partial<Record<Name, Spot[]>> {
  const placeOf = placesIn(pair[0]);
  if (!placeOf) return {};
  const ends = NAMES.map((name) => {
    const { from, to } = LINES[name];
    return { name, from: placeOf(from), to: moved[name] ?? placeOf(to) };
  });
  const found: Partial<Record<Name, Spot[]>> = {};
  for (const spot of changedIn(pair)) {
    const [{ name }] = ends
      .map(({ name, from, to }) => ({ name, away: awayFrom(spot, from, to) }))
      .sort((a, b) => a.away - b.away);
    (found[name] ??= []).push(spot);
  }
  return found;
}

// The way the line runs near a place: straight from end to end, or where the pixels of the line itself lie
function wayAt(
  name: Name,
  bare: Seen,
  near: Spot,
  from: Spot,
  to: Spot,
  colour: Rgb,
) {
  const isBent = ["curved", "parallel", "loop"].includes(name);
  if (!isBent) {
    const long = distance(from, to);
    return { x: (to.x - from.x) / long, y: (to.y - from.y) / long, on: to };
  }
  const line = spotsWhere(
    bare,
    (x, y) => by(bare.at(x, y), colour) < 110,
    near,
    12,
  );
  const on = middleOf(line);
  // The axis along which they are spread most
  const [xx, xy, yy] = [
    mean(line.map(({ x }) => (x - on.x) ** 2)),
    mean(line.map(({ x, y }) => (x - on.x) * (y - on.y))),
    mean(line.map(({ y }) => (y - on.y) ** 2)),
  ];
  const turn = Math.atan2(2 * xy, xx - yy) / 2;
  return { x: Math.cos(turn), y: Math.sin(turn), on };
}

const runsIn = (all: readonly number[]) => {
  const sorted = [...all].sort((a, b) => a - b);
  return sorted.filter((one, i) => i === 0 || one - sorted[i - 1] > 1.6).length;
};

// How far a line's arrow head begins before the middle of its node, for a straight line from side to side: where it is
// higher than the line
function headOf(
  name: Name,
  bare: Seen,
  from: Spot,
  to: Spot,
  colour: Rgb,
): number {
  const ahead = Math.sign(from.x - to.x);
  const high = (x: number) =>
    Array.from({ length: 61 }, (_, i) => bare.at(x, to.y - 30 + i)).filter(
      (one) => by(one, colour) < 110,
    ).length;
  const usual = high(from.x + (to.x - from.x) * 0.4) || lineOf(name).width;
  for (let away = 70; away > 0; away -= 1)
    if (high(to.x + ahead * away) > Math.max(usual, lineOf(name).width) + 1)
      return away;
  return 0;
}

export interface Look {
  /** Another colour than the line's own */
  readonly colour?: string;
  /** Where the line ends, if elsewhere */
  readonly to?: Spot;
}

/** What is wrong with the strokes of a line: nothing where all is as promised */
export function faultsOf(name: Name, pair: Pair, look: Look = {}): string[] {
  const placeOf = placesIn(pair[0]);
  if (!placeOf) return ["the graph is not in the picture"];
  const [bare, marked] = pair;
  const moved = look.to ? { [name]: look.to } : {};
  const strokes = strokesByLine(pair, moved)[name] ?? [];
  if (strokes.length < 20) return [`${name}: no strokes`];
  const { width, color } = lineOf(name);
  const colour = rgbOf(look.colour ?? color);
  const from = nodeNear(bare, placeOf(LINES[name].from));
  const to = nodeNear(bare, look.to ?? placeOf(LINES[name].to));
  const middle = middleOf(strokes);
  const way = wayAt(name, bare, middle, from, to, colour);
  // Along the line towards its end, and across it
  const flat = strokes.map((spot) => {
    const [x, y] = [spot.x - way.on.x, spot.y - way.on.y];
    return { u: x * way.x + y * way.y, v: y * way.x - x * way.y };
  });
  const across = flat.map(({ v }) => v);
  const [above, below] = [-Math.min(...across), Math.max(...across)];
  const wanted = Math.max(7, width / 2 + 4);
  // A loop turns within the strokes. Less than this is what 14 px in all are on the widest line
  const [less, more] = name === "loop" ? [4, 4] : [1.2, 2.5];
  const faults: string[] = [];
  const check = (isRight: boolean, says: string) => {
    if (!isRight) faults.push(`${name}: ${says}`);
  };
  for (const [side, far] of [
    ["one", above],
    ["the other", below],
  ] as const)
    check(
      far >= wanted - less && far <= wanted + more,
      `the strokes reach ${far.toFixed(1)} px to ${side} side of the line's middle, not about ${wanted}`,
    );
  // Two on each side, just beyond the line
  const edge = width / 2 + 2;
  const runs = [-1, 1].map((side) =>
    runsIn(
      flat
        .filter(({ v }) => Math.abs(v * side - edge) <= 0.6)
        .map(({ u }) => u),
    ),
  );
  // Those of the short line may meet its arrow head
  const isTwo = (count: number) =>
    name === "short" ? count >= 2 : count === 2;
  check(
    runs.every(isTwo),
    `${runs.join(" and ")} strokes beside the line, not 2`,
  );
  const beyond = (side: number) =>
    mean(flat.filter(({ v }) => v * side > width / 2).map(({ u }) => u));
  check(Math.abs(beyond(1) - beyond(-1)) >= 1.5, "the strokes do not slant");
  // Solid across the whole line, also over a gap of it
  const ground = marked.at(5, 5);
  const inLine = new Set(
    spotsWhere(
      marked,
      (x, y) => by(marked.at(x, y), ground) > by(colour, ground) * 0.4,
      middle,
      wanted + 6,
    )
      .map(({ x, y }) => ({
        u: (x - middle.x) * way.x + (y - middle.y) * way.y,
        v: Math.round((y - way.on.y) * way.x - (x - way.on.x) * way.y),
      }))
      .filter(({ u }) => Math.abs(u) <= wanted + 5)
      .map(({ v }) => v),
  );
  const rows = Array.from({ length: 11 }, (_, i) => i - 5);
  check(
    rows.every((v) => inLine.has(v)),
    "the strokes have gaps",
  );
  // The strongest pixel is one that a stroke covers whole
  const strongest = strokes
    .map(({ x, y }) => marked.at(x, y))
    .sort((a, b) => by(b, ground) - by(a, ground))
    .slice(0, 8);
  const off = Math.min(...strongest.map((one) => by(one, colour)));
  check(
    off <= 48,
    `the strokes are ${strongest[0].join()}, not ${colour.join()}`,
  );
  // The place along the line
  const nearest = Math.min(...strokes.map((spot) => distance(spot, to)));
  const radius = radiusOf(name);
  check(nearest >= radius, "the strokes lie on the node");
  if (name === "short") {
    const half = {
      x: (from.x + to.x) / 2,
      y: (from.y + to.y) / 2,
    };
    const away = distance(middle, half);
    check(away <= 3.5, `the strokes are ${away.toFixed(1)} px from the middle`);
  } else {
    check(
      nearest <= radius + 45,
      `the strokes are ${nearest.toFixed(0)} px from the middle of the node, not near the arrow head`,
    );
    const isLevel = Math.abs(from.y - to.y) < 1 && distance(from, to) > 0;
    if (isLevel && !["curved", "parallel"].includes(name)) {
      const head = headOf(name, bare, from, to, colour);
      check(head > 0, "no arrow head is seen");
      check(nearest >= head, "the strokes lie on the arrow head");
    }
  }
  return faults;
}

/** The nodes of a picture that the strokes cover in part: pixels that were a node's and are another colour */
export const nodesCovered = (pair: Pair): number =>
  changedIn(pair).filter(({ x, y }) =>
    [GREY, rgbOf(MARKERS.left.color), rgbOf(MARKERS.right.color)].some(
      (colour) => isLike(pair[0].at(x, y), colour),
    ),
  ).length;
