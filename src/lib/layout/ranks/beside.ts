// The lines between two nodes of one rank, where ranks with boxes stand side by side: each leaves its box at the left,
// runs up or down before the rank, and comes back to the other box there, behind none of those between them.
import { lanesFor } from "../lanes.js";
import { endsOf, type Put } from "./form.js";
import type { Net } from "./net.ts";
import { pairOf } from "./outline.js";

// The nearest one leaves room for the head of an arrow, and all of them are within what the whole view keeps free beside
// the first rank
const [NEAREST, LANE, LANES] = [16, 6, 12];
/** What a rank with such lines keeps free before it */
export const BEFORE = NEAREST + LANES + 8;

/** By its nodes, where along the ranks each of these lines runs */
export function besideRanks({ rank, beside }: Net, puts: readonly Put[]) {
  const round = new Map<string, number>();
  const aside = new Map(puts.map((put) => [put.node, put.aside]));
  const byRank = new Map<number, Put[]>();
  for (const put of puts) {
    const there = byRank.get(rank[put.node]);
    if (there) there.push(put);
    else byRank.set(rank[put.node], [put]);
  }
  for (const all of byRank.values()) {
    const [start] = endsOf(all.map(({ along, wide }) => along - wide[0]));
    const lanes = lanesFor(
      all.flatMap(({ node }) =>
        [...new Set(beside[node])].map((other) => {
          const [from, to] = endsOf([aside.get(node)!, aside.get(other)!]);
          return { key: pairOf(node, other), from, to };
        }),
      ),
    );
    const lane = Math.min(LANE, LANES / Math.max(1, lanes.length - 1));
    lanes.forEach((pairs, i) =>
      pairs.forEach((pair) => round.set(pair, start - NEAREST - i * lane)),
    );
  }
  return round;
}
