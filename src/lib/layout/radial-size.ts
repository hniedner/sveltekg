// How large the parts of the radial layout in columns are, so that all of it is seen at full size and its names have room.
import type { Columns, Side, Slot } from "./columns.ts";
import type { Crown } from "./crown.ts";
import type { Family } from "./kin.ts";
import { viewOf, type Seen } from "./seen.js";

// What is left free around the whole, in pixels, at both sides together
const FREE = 80;
// A row, of the height of a line and at most: names are written closer before any is left out
const [TIGHT, MOST_ROW] = [0.875, 36];
// Two columns may cut so many of the names beside the middle
const MOST_CUT = 0.7;
/** The least room for a name */
export const LEAST_NAME = 70;
// From the middle to the first column at least, and of half the columns' height
const [NEAR, STEEP] = [150, 0.5];
const [LEAST_STEP, MOST_STEP] = [110, 200];
// Between a node and the end of the view, but for its name
export const BESIDE = 24;
// A name in a column may be so wide where the view has the room
const LONG = 320;
// Of a node over another one, where rows are close, and between two such places
const DOT = 7;
const DOTS = 8;
// Between two rows above the middle, and from it to the first
const [LEAST_RANK, MOST_RANK] = [28, 60];
export const FIRST = 64;
// Of the columns' height, how much may be above the middle
const [HALF, UP] = [0.5, 0.9];
// In a single column so many that the middle leads to may stand above it
const FEW = 8;
// A graph that has grown or shrunk keeps what it had up to so many times that, or down to such a part of it: one node more
// or less does not turn the picture
const KEPT = 1.5;

/** Its measures: a graph that grows keeps those of the widths */
export interface Sizes {
  readonly row: number;
  /** From the middle up to the top of the columns, and down to their end */
  readonly up: number;
  readonly down: number;
  /** From the middle to the first column */
  readonly first: number;
  readonly step: number;
  /** Between two rows above the middle; in a single column between it and the next rows */
  readonly rank: number;
  /** Where rows are close nodes stand in so many places side by side, so far apart */
  readonly dots: number;
  readonly dot: number;
  /** Something stands above the middle */
  readonly isUp: boolean;
  /** There is one column, below the middle and to its right */
  readonly isOne: boolean;
  /** By side, from the middle to where names end */
  readonly end: Readonly<Record<Side, number>>;
  /** The units of the layout to a pixel where all is seen */
  readonly scale: number;
}

const between = (least: number, value: number, most: number) =>
  Math.max(least, Math.min(most, value));

/** How high so many rows are, where they have so much room */
export const rowIn = (free: number, rows: number, line: number) =>
  between(TIGHT * line, free / rows, MOST_ROW);

const most = (values: Iterable<number>): number => {
  let found = 0;
  for (const value of values) found = Math.max(found, value);
  return found;
};

// The rows as high as the view has room for. What stands above the middle has the more of them beside it the higher it is
function heights(rows: number, ranks: number, free: number, line: number) {
  const row = rowIn(free, rows, line);
  const all = row * rows;
  const wanted = ranks === 0 ? 0 : FIRST + MOST_RANK * (ranks - 1) + line;
  const up = between(HALF * all, wanted, UP * all);
  const high = Math.max(up, free - (all - up));
  const rank = between(
    LEAST_RANK,
    (high - FIRST - line) / Math.max(1, ranks - 1),
    MOST_RANK,
  );
  const crown = ranks === 0 ? 0 : FIRST + rank * (ranks - 1) + line;
  const scale = Math.max(1, (Math.max(up, crown) + all - up) / free);
  return { row, up, down: all - up, rank, scale };
}

export const dotsFor = (row: number, scale: number) => ({
  dots: Math.ceil((DOT * scale) / row),
  dot: DOTS * scale,
});

/** How far one in a row is moved towards the middle, or from it in a single column, for the next ones */
export const asideOf = (row: number, { dots, dot }: Sizes) =>
  (Math.round(row) % dots) * dot;

/** How wide a name is when it is written in full, by the id of its node */
type Full = (id: string) => number;

// What nearly all have enough with
const usual = (all: number[]): number =>
  all.sort((a, b) => a - b)[Math.floor(0.95 * all.length)] ?? 0;

// The steps of a side after the first, and the names' width that nearly all have enough with, in pixels
function needsOf(slots: readonly Slot[], own: Side, full: Full) {
  const side = slots.filter((slot) => slot.side === own);
  return {
    steps: most(side.map(({ step }) => step - 1)),
    names: Math.min(LONG, usual(side.map(({ kin }) => full(kin.id)))),
  };
}

export function sizesOf(
  { slots, rows }: Columns,
  crown: Crown,
  full: Full,
  seen: Seen,
): Sizes {
  const { width, height } = viewOf(seen);
  const over = [...crown.values()];
  const ranks = most(over.map(({ row }) => row + 1));
  const own = heights(rows, ranks, height - FREE, seen.line);
  const { scale } = own;
  const [left, right] = [needsOf(slots, -1, full), needsOf(slots, 1, full)];
  const steps = left.steps + right.steps;
  const wide = scale * (width - 2 * BESIDE);
  const near = Math.max(NEAR, STEEP * own.up);
  const room = wide - scale * (left.names + right.names);
  const step = between(
    LEAST_STEP,
    (room - 2 * near) / Math.max(1, steps),
    Math.max(LEAST_STEP, MOST_STEP * scale),
  );
  const reach = most(over.map(({ x }) => Math.abs(x) + 60));
  const far = Math.max(near, 1.6 * reach);
  const first = between(near, (room - steps * step) / 2, far);
  // How far beyond its first column a side reaches with names up to so wide
  const reachOf = (own: Side, widest: number) =>
    usual(
      slots
        .filter(({ side }) => side === own)
        .map(({ kin, step: at }) => {
          return (at - 1) * step + scale * Math.min(widest, full(kin.id));
        }),
    );
  // Both sides have the same for that, but for what one of them does not need, or needs at least
  const free = wide - 2 * first;
  const endOf = (own: Side, other: Side) => {
    const most = free - reachOf(other, LEAST_NAME);
    const even = Math.max(free / 2, free - reachOf(other, LONG));
    const least = reachOf(own, LEAST_NAME);
    return first + between(least, even, most) + BESIDE * scale;
  };
  return {
    ...{ ...own, ...dotsFor(own.row, scale), first, step },
    ...{ isUp: crown.size > 0, isOne: false },
    end: { "-1": endOf(-1, 1), "1": endOf(1, -1) },
  };
}

// From the first to the last node of the longest row above the middle
function longest(crown: Crown): number {
  const rows: number[][] = [];
  crown.forEach(({ x, row }) => (rows[row] ??= []).push(x));
  return most(rows.map((xs) => Math.max(...xs) - Math.min(...xs)));
}

/**
 * Whether a row above the middle is longer than the view shows at full size, or in a single column the middle leads to
 * more than a few. `last`: what the graph had before it changed
 */
export function isLong(
  { middle, above }: Family,
  crown: Crown,
  isOne: boolean,
  seen: Seen,
  last?: Pick<Sizes, "isUp">,
): boolean {
  const nearest = new Set(middle.map(({ id }) => id));
  const [size, room] = isOne
    ? [above.filter(({ parent }) => nearest.has(parent!.id)).length, FEW]
    : [longest(crown), viewOf(seen).width];
  const kept = last?.isUp ? KEPT : 1 / KEPT;
  return size > room * (last ? kept : 1);
}

/** Whether two columns cut few enough of their names, where nothing is drawn smaller for them */
export function fits(
  { slots }: Columns,
  { first, step, scale, end }: Sizes,
  full: Full,
  seen: Seen,
): boolean {
  const inner = new Set(slots.map(({ kin }) => kin.parent?.id));
  const wide = end[1] + end[-1];
  const seenOf = Math.min(1, (scale * viewOf(seen).width) / wide);
  const isCut = ({ kin: { id }, side, step: at }: Slot) => {
    const free = seenOf * end[side] - first - (at - 1) * step;
    // The names of those on which others hang are over or under them, on two lines
    const needed = inner.has(id) ? full(id) / 4 : full(id);
    return free / scale < BESIDE + needed;
  };
  return slots.filter(isCut).length <= MOST_CUT * slots.length;
}
