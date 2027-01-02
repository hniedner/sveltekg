// The radial layout where a view has no room for two columns with their names: the same in a single one. What stands above
// the middle, the middle, and what is beside it, the left column before the right one; each name at the right of its node.
import type { GraphData } from "../data.ts";
import type { Columns } from "./columns.ts";
import type { Descent } from "./crown.ts";
import type { NameRoom } from "./drawn.ts";
import type { Family } from "./kin.ts";
import type { Line } from "./line.ts";
import type { Place, Places } from "./place.ts";
import { besideLine } from "./radial-lines.js";
import { asideOf, BESIDE, dotsFor, rowIn, type Sizes } from "./radial-size.js";
import { lanesFor } from "./lanes.js";
import { RADIUS, viewOf, type Seen } from "./seen.js";

// What is left free above and below, in pixels, so that the first name stands below the buttons; or less for more rows.
// And at the left, where lines go round others
const [FREE, LITTLE, MARGIN] = [100, 60, 36];
// How far the buttons and what is free beside them reach into the view
const BUTTONS = 120;
// From each node to those that hang on it
const INDENT = 28;
// All steps above the middle, of the view's width at most
const STEPS = 0.3;
// Between the middle and the first row above or below it, in rows
const SET_OFF = 1.6;
// A line goes down beside the rows, and over to its node in the last so many, or in fewer where rows are close
const [TURN, LEAST_TURN] = [0.8, 0.35];
// So much of that is behind where the name of the node that it comes from begins, which it is to pass below
const PASSED = 0.3;
// A line over fewer rows passes them where they are
const NEXT = 2.5;
// Between two lines that go round, and for all of them, in pixels
const [LANE, EDGE] = [6, 20];

/** Whether the first of these names reaches under the buttons, where the picture is in the middle of the view */
export function isUnderButtons(
  rows: Descent["rows"],
  full: (id: string) => number,
  seen: Seen,
): boolean {
  const { width } = viewOf(seen);
  const { letters = 1 } = seen;
  const ends = rows.map(({ id, step }) => step * INDENT + BESIDE + full(id));
  const widest = ends.reduce((a, b) => Math.max(a, b), 0);
  return (
    Math.max(0, (width - widest) / 2) + ends[0] > width - BUTTONS / letters
  );
}

/** Of so many rows beside the middle and `above` it; `isLow`: the first name is to stand below the buttons in any case */
export function foldedSizes(
  rows: number,
  above: number,
  isLow: boolean,
  seen: Seen,
): Sizes {
  const { width, height } = viewOf(seen);
  const all = rows + above + 2 * SET_OFF;
  const isTight = rowIn(height - FREE, all, seen.line) * all > height - FREE;
  // As small as the letters are, or the view would show it larger, up to its edge
  const letters = isLow ? (seen.letters ?? 1) : 1;
  const free = height - (isTight && !isLow ? LITTLE : FREE) / letters;
  const row = letters * rowIn(free, all, seen.line);
  const scaleFor = (rank: number) =>
    Math.max(letters, (row * (rows + above) + 2 * rank) / free);
  // The name of the middle has a line's height to itself, however close the rows are
  const rank = Math.max(SET_OFF * row, seen.line * scaleFor(SET_OFF * row));
  const scale = scaleFor(rank);
  const [step, end] = [INDENT * scale, (width - MARGIN) * scale];
  return {
    // How far the columns reach is asked of two of them only
    ...{ row, rank, up: 0, down: 0, scale },
    ...{ ...dotsFor(row, scale), first: step, step },
    ...{ isUp: above > 0, isOne: true, end: { "-1": end, "1": end } },
  };
}

export function foldedPlaces(
  above: Descent["rows"],
  middle: Family["middle"],
  { slots }: Columns,
  sizes: Sizes,
): Map<string, Place> {
  const { first, step, row, rank } = sizes;
  const down = rank + (middle.length - 1) * row;
  const deepest = above.reduce((most, each) => Math.max(most, each.step), 1);
  const high = Math.min(step, (STEPS * sizes.end[1]) / deepest);
  return new Map([
    ...above.map(({ id, step: steps }, i) => {
      const own = above.length - 1 - i;
      const x = steps * high + asideOf(own, sizes);
      return [id, { x, y: rank + own * row }] as const;
    }),
    ...middle.map(({ id }, i) => [id, { x: 0, y: -i * row }] as const),
    ...slots.map(({ kin, step: steps, row: own }) => {
      const x = first + (steps - 1) * step + asideOf(own, sizes);
      return [kin.id, { x, y: -down - own * row }] as const;
    }),
  ]);
}

type Ends = readonly [Place, Place];

// How far left of the middle each of these lines goes round, by its number
function aside(ends: ReadonlyMap<number, Ends>, scale: number) {
  const lanes = lanesFor(
    [...ends].map(([edge, places]) => {
      const [from, to] = places.map(({ y }) => -y).sort((a, b) => a - b);
      return { key: String(edge), from, to };
    }),
  );
  const lane = scale * Math.min(LANE, EDGE / lanes.length);
  return new Map(
    lanes.flatMap((keys, i) =>
      keys.map((key) => [Number(key), RADIUS + (i + 1) * lane] as const),
    ),
  );
}

// How high a line goes over to a node under the one that it comes from. To the first of them it has one row, of which the
// upper node's name takes half a line; where rows are no higher than that none of the names has room
function turnOf({ row, scale }: Sizes, line: number): number {
  const below = (row - (line * scale) / 2) / (1 - PASSED);
  return below <= 0
    ? TURN * row
    : Math.min(TURN * row, Math.max(LEAST_TURN * row, below));
}

/** By the edges' order: down from each node to those under it; all others round all rows, beside each other at the left */
export function foldedLines(
  { edges }: GraphData,
  places: Places,
  parents: ReadonlyMap<string, string>,
  sizes: Sizes,
  seen: Pick<Seen, "line">,
): Line[] {
  const { row, rank, scale } = sizes;
  const turn = turnOf(sizes, seen.line);
  // From the lower end up. All that stands above the middle is `rank` over it at least, and else one row over the next
  const over = ([low, high]: Ends): readonly [number, number] => {
    // Back to the middle it goes above the name of that
    if (low.y <= 0 && high.y > 0) return [0.4 * rank, rank];
    return [0, high.y > 0 ? TURN * row : turn];
  };
  const along = (ends: Ends, isUp: boolean): Line => {
    const high = ends[1].y - ends[0].y;
    const [from, to] = over(ends).map((at) => Math.min(1, at / high));
    // At the right of the nodes are their names
    const line = { along: "y", isLeft: true } as const;
    return isUp
      ? { ...line, from, to }
      : { ...line, from: 1 - to, to: 1 - from };
  };
  const round = new Map<number, Ends>();
  const lines = edges.map(({ source, target }, edge): Line => {
    const [a, b] = [places.get(source)!, places.get(target)!];
    if (parents.get(source) === target) return along([a, b], true);
    if (parents.get(target) === source) return along([b, a], false);
    if (Math.abs(a.y - b.y) >= NEXT * row) round.set(edge, [a, b]);
    return besideLine(a, b, 1.1 * row);
  });
  aside(round, scale).forEach((far, edge) => {
    const [a, b] = round.get(edge)!;
    lines[edge] = { round: (a.x + far) / Math.abs(a.y - b.y) };
  });
  return lines;
}

/** At the right of their nodes, on two lines where the rows are so high and no line begins below */
export function foldedNames(
  ids: Iterable<string>,
  parents: ReadonlyMap<string, string>,
  widthAt: (id: string) => number,
  isHigh: boolean,
): [string, NameRoom][] {
  const inner = new Set(parents.values());
  return [...ids].map((id) => {
    const lines = isHigh && !inner.has(id) ? 2 : 1;
    const room = {
      side: "right",
      lines,
      width: widthAt(id),
      only: true,
    } as const;
    return [id, room];
  });
}
