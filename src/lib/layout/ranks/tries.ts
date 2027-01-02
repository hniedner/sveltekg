// The ways in which a graph can be drawn in ranks, and how much of it a reader sees in each.
import { scaleOf, roomIn } from "./fit.js";
import {
  gapsIn,
  largestOf,
  sumOf,
  type Form,
  type Put,
  type Ranked,
  type Reach,
  type Rungs,
} from "./form.js";
import { boxed } from "./boxed.js";
import { lying } from "./lying.js";
import type { Choice, Names } from "./names.ts";
import { asideOf } from "./places.js";
import { upright } from "./upright.js";

// How wide the way before each rank must be, by how far aside its edges go there: none that all run straight
function waysOf(
  { seats, order }: Ranked,
  at: Float64Array,
  form: Form,
): number[] {
  const ways = order.map(() => form.straight);
  seats.forEach(({ own, down }, index) => {
    for (const to of down) {
      const share = Math.min(1, Math.abs(at[index] - at[to]) / FAR);
      const wide = form.straight + share * (form.channel - form.straight);
      ways[own + 1] = Math.max(ways[own + 1], wide);
    }
  });
  return ways;
}

/**
 * Where the ranks are along, and the free ways between them, with `spare` units more than need be: first each rank from
 * the top down is up to `most` times as deep, and the ways have the rest
 */
export function ranksAlong(
  form: Form,
  needed: readonly number[],
  spare = 0,
  most = 1,
) {
  let left = spare;
  const depths = needed.map((_, number) => {
    const [before, after] = form.depth(number);
    const more = Math.min(left, (before + after) * (most - 1));
    left -= more;
    return { before, after, times: 1 + more / (before + after) };
  });
  const wider = 1 + left / Math.max(1, sumOf(needed.slice(1)));
  const along: number[] = [];
  const ways: [number, number][] = [];
  let end = 0;
  needed.forEach((way, number) => {
    const { before, after, times } = depths[number];
    const start = number === 0 ? 0 : end + wider * way;
    if (number > 0) ways.push([end, start]);
    along.push(start + times * before);
    end = start + times * (before + after);
  });
  return { along, ways, end, times: depths.map(({ times }) => times) };
}

// Aside of which an edge needs the whole of a way
const FAR = 120;

/** How much of a graph is seen */
export interface Sized {
  readonly isLying: boolean;
  /** How large it could be seen, by what it takes along and aside */
  readonly along: number;
  readonly aside: number;
  /** How much of the names is seen, from 0 to 1. It is counted when it is asked for */
  readonly named: (this: void) => number;
}

/** A way to draw ranks */
interface Way extends Sized {
  readonly choice: Choice;
  readonly ranked: Ranked;
}

export interface Tried extends Way {
  readonly ways: readonly number[];
  readonly form: Form;
  readonly at: Float64Array;
}

export const putAll = (
  { seats }: Ranked,
  form: Form,
  at: Float64Array,
  rungs: Rungs,
): Put[] => seats.flatMap((_, index) => form.put(index, at[index], rungs));

// Down to this scale the names of all rows find room, and below it at once much fewer: of two rows one, or none
const NAMED = 0.85;
const FEWER = 0.7;
export const seenAt = (size: number) =>
  size < NAMED ? (FEWER * size) / NAMED : 1;

/** How much of the names is seen where they have room for this share of them */
export const namedIn = (puts: readonly Put[], share: number): number =>
  (share * sumOf(puts.map(({ kept }) => kept))) / puts.length;

// The whole view and closer ones, where one reads: twice and four times as large. Names are looked for only at some zooms
// between these, so they come somewhat later than they have room
const ZOOMS = [1, 1.7, 3.4];
const inViews = (size: number) =>
  sumOf(ZOOMS.map((zoom) => seenAt(zoom * size))) / ZOOMS.length;

/** How much of a graph is seen that is laid out like this, or that stands so large aside as is known */
export function sized(
  puts: readonly Put[],
  names: Names,
  isLying: boolean,
  { isColumn = false, large }: { isColumn?: boolean; large?: number } = {},
): Sized {
  const { seen } = names;
  const { width, height } = roomIn(seen);
  const high: Reach = isColumn ? [0, 0] : [seen.line, seen.line];
  const sizeOn = (side: "along" | "aside") => {
    const isAcross = isLying === (side === "along");
    const marks = puts.map(({ [side]: at, wide }) => {
      return { at, wide: isAcross ? wide : high };
    });
    return scaleOf(marks, isAcross ? width : height, isColumn);
  };
  const along = sizeOn("along");
  const aside = large ?? sizeOn("aside");
  const roomy = () => {
    if (!isLying) return inViews(aside);
    // Beyond the last rank nothing is beside a name
    const last = largestOf(puts.map((put) => put.along));
    const free = puts.filter((put) => put.along === last).length / puts.length;
    return free * inViews(aside) + (1 - free) * inViews(Math.min(along, aside));
  };
  const named = () => namedIn(puts, roomy());
  return { isLying, along, aside, named };
}

/** How much of a graph is seen in a way at most, which is counted at once, and what is laid out for it */
interface Draft extends Way {
  full(this: void): Tried;
}

const formOf = ({ boxes }: Names, isLying: boolean) => {
  if (!isLying) return upright;
  return boxes ? boxed : lying;
};

/** The ranks in this order, with the names laid out like this */
export function draft(
  ranked: Ranked,
  names: Names,
  isLying: boolean,
  choice: Choice,
): Draft {
  const { seats, order } = ranked;
  const form = formOf(names, isLying)(ranked, names, choice);
  // With all edges straight, and no rank wider than it must be
  const straight = order.map(() => form.straight);
  const none = new Float64Array(seats.length);
  const puts = putAll(ranked, form, none, ranksAlong(form, straight));
  const widest = order.map(
    (rank, number) => 1 + sumOf(gapsIn(form, rank, number)),
  );
  const { width, height } = roomIn(names.seen);
  const large = (isLying ? height : width) / largestOf(widest);
  return {
    ...sized(puts, names, isLying, { large }),
    ...{ ranked, choice },
    full() {
      const at = asideOf(ranked, form);
      const ways = waysOf(ranked, at, form);
      const all = putAll(ranked, form, at, ranksAlong(form, ways));
      return { ranked, form, at, ways, choice, ...sized(all, names, isLying) };
    },
  };
}

// The usual names, to find the way of drawing by
export const USUAL = { leaves: 1, inner: 2, widest: 200 } as const;

/** The ways that are compared first */
export const rough = (ranked: Ranked, names: Names, isLying: boolean) =>
  (isLying ? [Infinity, 3] : [Infinity, 12, 0]).map((most) =>
    draft(ranked, names, isLying, { ...USUAL, most }),
  );

// By how much larger another way must be seen for it to be taken, up to where all names have room
const LARGER = 1.05;
const ENOUGH = 1;

const sizeOf = ({ along, aside }: Sized) => Math.min(along, aside);
const isLarger = (next: Sized, best: Sized) =>
  Math.min(ENOUGH, sizeOf(next)) > Math.min(ENOUGH, sizeOf(best)) * LARGER;

// The best of them. One that is not better even at the most need not be laid out
const bestOf = (
  drafts: readonly Draft[],
  isBetter: (next: Sized, best: Sized) => boolean,
): Tried =>
  drafts.slice(1).reduce((best, next) => {
    if (!isBetter(next, best)) return best;
    const tried = next.full();
    return isBetter(tried, best) ? tried : best;
  }, drafts[0].full());

// Of more nodes the whole view is an overview, for which it does to count
const MANY = 300;

/** The one seen the largest */
export const largest = (drafts: readonly Draft[], count: number): Way =>
  count <= MANY
    ? bestOf(drafts, isLarger)
    : drafts.reduce((best, next) => (isLarger(next, best) ? next : best));

// Of more nodes, or in a picture so small, few names are seen
const FEW = 400;
const TINY = 0.15;

const WIDEST = [200, 320];
const LEAVES = [1, 2] as const;

// Where not all names are seen in the whole picture anyway, another way must show so many times more of them
const MORE = 1.03;

// How much of the names is seen; where that is the same, the larger one
const worth = (tried: Sized) => tried.named() + sizeOf(tried) / 1000;

const isBetter = (next: Sized, best: Sized) =>
  worth(next) > worth(best) * (sizeOf(next) < NAMED ? MORE : 1);

/** The one that shows the most, the first of those that show as much */
export const clearest = <T extends Sized>(tried: readonly T[]): T =>
  tried.reduce((best, next) => (isBetter(next, best) ? next : best));

/** This way in this order, with the names as wide, or in as many lines, as shows most of them */
export function refined(ranked: Ranked, names: Names, best: Way): Tried {
  const { isLying, choice } = best;
  const as = (next: Partial<Choice>) =>
    draft(ranked, names, isLying, { ...choice, ...next });
  const inners = isLying ? ([1, 2] as const) : ([2, 3] as const);
  if (ranked.seats.length > FEW || sizeOf(best) < TINY)
    return as({ inner: inners[0] }).full();
  return bestOf(
    WIDEST.flatMap((widest) =>
      LEAVES.flatMap((leaves) =>
        inners.map((inner) => as({ widest, leaves, inner })),
      ),
    ),
    isBetter,
  );
}
