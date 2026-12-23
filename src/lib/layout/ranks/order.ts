// The order of the seats in each rank, with few edges that cross. Two that share several ranks have the same order in
// all of them.
import { endsOf, sumOf } from "./form.js";
import type { Seat } from "./seats.ts";
import { Spread } from "./spread.js";

/** By rank, the numbers of the seats that keep room there, in their order */
export type Order = number[][];

// The ranks are gone through until so many times in a row bring no fewer crossings
const STALE = 5;
// How often neighbours are tried after each time
const ROUNDS = 4;
// Steps of work after which it ends: in graphs that take more, hardly any line crosses fewer others after them
const WORK = 4.5e5;

type Step = 1 | -1;

/** The places of the seats in the ranks, and the seats that a line from the rank before or to the one after leads to */
class Ranks {
  readonly seats: readonly Seat[];
  readonly order: Order;
  // By seat and rank
  readonly #at: number[][];
  readonly #beside: Record<Step, number[][][]>;
  work = 0;

  constructor(seats: readonly Seat[], order: Order) {
    this.seats = seats;
    this.order = order;
    this.#at = seats.map(() => []);
    const into: number[][][] = seats.map(() => []);
    const outOf: number[][][] = seats.map(() => []);
    this.#beside = { [-1]: into, 1: outOf };
    const join = (over: number, under: number, rank: number) => {
      (outOf[over][rank - 1] ??= []).push(under);
      (into[under][rank] ??= []).push(over);
    };
    seats.forEach(({ first, last }, seat) => {
      for (let rank = first + 1; rank <= last; rank += 1)
        join(seat, seat, rank);
    });
    seats.forEach(({ up }, seat) => {
      for (const to of up) {
        const { own } = seats[to];
        // A line without room of its own is not counted where it crosses others
        if (this.has(seat, own + 1)) join(to, seat, own + 1);
      }
    });
    order.forEach((_, rank) => this.number(rank));
  }

  number(rank: number): void {
    this.order[rank].forEach((seat, index) => this.put(seat, rank, index));
  }

  put(seat: number, rank: number, index: number): void {
    this.#at[seat][rank] = index;
  }

  at(seat: number, rank: number): number {
    return this.#at[seat][rank];
  }

  /** The places of what leads to a seat from the rank `rank + step` */
  near(seat: number, rank: number, step: Step): number[] {
    return this.#lines(seat, rank, step).map((to) => this.at(to, rank + step));
  }

  #lines(seat: number, rank: number, step: Step): readonly number[] {
    return this.#beside[step][seat][rank] ?? [];
  }

  /** By how many crossings fewer the edges of two have when they change places. Only neighbours may */
  gain(a: number, b: number, rank: number): number {
    if (this.at(b, rank) !== this.at(a, rank) + 1) return -Infinity;
    return this.#gain(a, b, rank, 1) + this.#gain(a, b, rank, -1);
  }

  #gain(a: number, b: number, rank: number, step: Step): number {
    const left = this.#lines(a, rank, step);
    const right = this.#lines(b, rank, step);
    this.work += left.length * right.length;
    let gain = 0;
    // A plain loop: it is what takes the longest of all
    for (const x of left) {
      const from = this.at(x, rank + step);
      for (const y of right) gain += Math.sign(from - this.at(y, rank + step));
    }
    // Each goes on in the next rank: these two change places there too
    return this.has(a, rank + step) && this.has(b, rank + step)
      ? gain + 1
      : gain;
  }

  swap(a: number, b: number, rank: number): void {
    const at = this.at(a, rank);
    this.order[rank].splice(at, 2, b, a);
    this.put(b, rank, at);
    this.put(a, rank, at + 1);
  }

  has(seat: number, rank: number): boolean {
    const { first, last } = this.seats[seat];
    return first <= rank && rank <= last;
  }
}

// How many edges between a rank and the one before it cross. An edge to a group counts for each of its nodes
function crossingsInto(ranks: Ranks, rank: number): number {
  // Sums over the places up to one, by a tree (Fenwick)
  const sums = new Float64Array(ranks.order[rank - 1].length + 1);
  const add = (at: number, weight: number) => {
    for (let i = at + 1; i < sums.length; i += i & -i) sums[i] += weight;
  };
  const upTo = (at: number) => {
    let sum = 0;
    for (let i = at + 1; i > 0; i -= i & -i) sum += sums[i];
    return sum;
  };
  let [count, total] = [0, 0];
  for (const seat of ranks.order[rank]) {
    const { length } = ranks.seats[seat].nodes;
    const from = ranks.near(seat, rank, -1);
    for (const at of from) count += length * (total - upTo(at));
    for (const at of from) add(at, length);
    total += length * from.length;
    ranks.work += 8 * from.length;
  }
  return count;
}

const crossingsOf = (ranks: Ranks): number =>
  sumOf(ranks.order.slice(1).map((_, i) => crossingsInto(ranks, i + 1)));

// Puts a rank in the order of what its seats lead to in the rank beside it. Those that are in both keep their order
function sortRank(ranks: Ranks, rank: number, step: Step): void {
  const seats = ranks.order[rank];
  const goals = new Map<number, number>();
  let last = -1;
  for (const seat of seats) {
    const near = ranks.near(seat, rank, step);
    ranks.work += near.length + 4;
    // One that leads to none goes with the one before it
    if (near.length > 0) last = sumOf(near) / near.length;
    goals.set(seat, last);
  }
  const isKept = (seat: number) => ranks.has(seat, rank + step);
  const kept = seats
    .filter(isKept)
    .sort((a, b) => ranks.at(a, rank + step) - ranks.at(b, rank + step));
  // The nearest goals that do not fall
  const rising = new Spread(
    [...kept.keys()],
    kept.slice(1).map((_, i) => ({ from: i, to: i + 1, room: 0 })),
  );
  let least = -Infinity;
  rising
    .to(
      kept.map((seat) => goals.get(seat)!),
      kept.map(() => 1),
    )
    .forEach((goal, i) => {
      // They fall by the last digits of equal means: two seats would then stand in two orders, and none can be kept
      least = Math.max(least, goal);
      goals.set(kept[i], least);
    });
  // Sorting is stable: of equals the first stays so
  ranks.order[rank] = [...seats.filter((seat) => !isKept(seat)), ...kept].sort(
    (a, b) => goals.get(a)! - goals.get(b)!,
  );
  ranks.number(rank);
}

// Has two neighbours change places in all ranks that both are in, if that takes crossings away
function tryPair(ranks: Ranks, a: number, b: number, rank: number): boolean {
  const [one, two] = [ranks.seats[a], ranks.seats[b]];
  // Once for each pair
  if (rank !== Math.max(one.first, two.first)) return false;
  const last = Math.min(one.last, two.last);
  let gain = 0;
  for (let each = rank; each <= last; each += 1) gain += ranks.gain(a, b, each);
  if (gain <= 0) return false;
  for (let each = rank; each <= last; each += 1) ranks.swap(a, b, each);
  return true;
}

// Tries all neighbours, until none changes places
function swapAll(ranks: Ranks): void {
  let isBetter = true;
  for (let i = 0; isBetter && i < ROUNDS && ranks.work < WORK; i += 1) {
    isBetter = false;
    ranks.order.forEach((order, rank) => {
      for (let at = 1; at < order.length; at += 1)
        if (tryPair(ranks, order[at - 1], order[at], rank)) isBetter = true;
    });
  }
}

// Has all ranks follow the one before them, or the one after them
function sweep(ranks: Ranks, step: Step): void {
  const { length } = ranks.order;
  for (let i = 1; i < length; i += 1)
    sortRank(ranks, step === -1 ? i : length - 1 - i, step);
  swapAll(ranks);
}

/** The seats of each rank in the order of the numbers `start` of their nodes */
export function begin(seats: readonly Seat[], start: readonly number[]): Order {
  const [, last] = endsOf(seats.map((seat) => seat.last));
  const all: Order = Array.from({ length: last + 1 }, () => []);
  const startOf = (seat: number) => start[seats[seat].nodes[0]];
  const sorted = [...seats.keys()].sort((a, b) => startOf(a) - startOf(b));
  for (const index of sorted)
    for (let rank = seats[index].first; rank <= seats[index].last; rank += 1)
      all[rank].push(index);
  return all;
}

/** The same, or another order where fewer edges cross: one near it, where it is how the seats have stood before */
export function order(
  seats: readonly Seat[],
  start: readonly number[],
  hasStood: boolean,
): Order {
  let best: Order = [];
  let least = Infinity;
  let work = 0;
  const run = (first: Step) => {
    const ranks = new Ranks(seats, begin(seats, start));
    ranks.work = work;
    let stale = 0;
    const look = () => {
      const crossings = crossingsOf(ranks);
      stale += 1;
      if (crossings >= least) return;
      best = ranks.order.map((rank) => [...rank]);
      [least, stale] = [crossings, 0];
    };
    swapAll(ranks);
    look();
    const isDone = () => least === 0 || stale >= STALE || ranks.work > WORK;
    for (let step = first; !isDone(); step = step === 1 ? -1 : 1) {
      sweep(ranks, step);
      look();
    }
    ({ work } = ranks);
  };
  run(-1);
  // Once more the other way round, which often ends better
  if (!hasStood) run(1);
  return best;
}
