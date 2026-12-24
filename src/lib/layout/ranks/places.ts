// Where the seats stand aside: each near the seats it is joined with, and as far from its neighbours as both need.
import { endsOf, gapsIn, sumOf, type Form, type Ranked } from "./form.js";
import { listsFor, sorted } from "./parts.js";
import type { Seat } from "./seats.ts";
import { Spread, type Gap } from "./spread.js";

const ROUNDS = 16;

const mean = (all: readonly number[]) => sumOf(all) / all.length;
const middle = (all: readonly number[]) => mean(endsOf(all));

// Where the seats would stand by what they are joined with in later ranks, or in earlier ones: one rank after another, so
// that a long chain follows its end at once
function wishes(
  seats: readonly Seat[],
  byRank: readonly number[],
  side: "up" | "down",
  at: ArrayLike<number>,
): Float64Array {
  const wished = Float64Array.from(at);
  for (const one of side === "up" ? byRank : [...byRank].reverse()) {
    const all = seats[one][side].map((to) => wished[to]);
    if (all.length > 0) wished[one] = side === "down" ? middle(all) : mean(all);
  }
  return wished;
}

// Heavy enough for all else to give way
const WALL = 1e6;

// Every rank between the walls, whose numbers follow those of the seats
const walled = (order: Ranked["order"], count: number): Gap[] =>
  order.flatMap((rank) => [
    { from: count, to: rank[0], room: 0 },
    { from: rank[rank.length - 1], to: count + 1, room: 0 },
  ]);

/** The place of each seat aside, between two walls if there are any */
export function asideOf(
  ranked: Ranked,
  form: Form,
  walls: readonly number[] = [],
): Float64Array {
  const { seats, order } = ranked;
  const count = seats.length;
  const gaps = walls.length > 0 ? walled(order, count) : [];
  order.forEach((rank, number) =>
    gapsIn(form, rank, number).forEach((room, i) =>
      gaps.push({ from: rank[i], to: rank[i + 1], room }),
    ),
  );
  const after = listsFor(count + walls.length);
  gaps.forEach(({ from, to }) => after[from].push(to));
  const spread = new Spread(sorted(after), gaps);
  const byRank = [...seats.keys()].sort((a, b) => seats[a].own - seats[b].own);
  const heavy = walls.map(() => WALL);
  const weights = {
    up: [...seats.map(({ up }) => 1 + up.length), ...heavy],
    down: [...seats.map(({ down }) => 1 + down.length), ...heavy],
  };
  const place = (wished: Float64Array, side: "up" | "down") => {
    wished.set(walls, count);
    return spread.to(wished, weights[side]);
  };
  let at = place(new Float64Array(count + walls.length), "up");
  for (let round = 0; round <= ROUNDS; round += 1) {
    const side = round % 2 === 0 ? "down" : "up";
    at = place(wishes(seats, byRank, side, at), side);
  }
  return at.slice(0, count);
}
