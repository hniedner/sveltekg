// Ranks one below the other, with each name at the right of its node. Many leaves of one node hang beside its line, one
// below the other, and to both sides of it where they are many.
import { RADIUS } from "../seen.js";
import {
  BESIDE,
  FREE,
  LINE,
  largestOf,
  ownIn,
  rowOf,
  type Form,
  type Ranked,
  type Reach,
} from "./form.js";
import { nameOf, type Choice, type Names } from "./names.js";
import type { Seat } from "./seats.ts";

/**
 * How far lines stay from nodes in a graph of so many: `out` from the leaves beside them, and `pass` from the room of
 * others. Dots may be granted `past`, however far apart the rows are: one is up to 0.27 of that (legible.ts), and half a
 * line 0.05. Many nodes are seen smaller, and would be no more than specks
 */
export const clearOf = (count: number) =>
  count > 100
    ? { out: 44, pass: 23, past: 135 }
    : { out: 26, pass: LINE, past: 72 };

// Along the ranks from a node, where edges run straight beside its name of two lines, also in a picture somewhat smaller
const HIGH = 34;

// The leaves beside the line of a node
function hungOf({ hung }: Seat, names: Names, choice: Choice) {
  // One row is empty between two relations
  const rows = hung.flatMap((group, i): (number | undefined)[] =>
    i > 0 ? [undefined, ...group] : [...group],
  );
  const isParted = rows.length > choice.most;
  const half = isParted ? Math.ceil(rows.length / 2) : rows.length;
  return rows.flatMap((node, i) => {
    if (node === undefined) return [];
    const side = i < half ? "after" : "before";
    const name = nameOf(names, choice, node, choice.leaves, side);
    return [{ ...name, down: i < half ? i : i - half }];
  });
}

/** More leaves than `most` hang to both sides of a line */
export function upright(ranked: Ranked, names: Names, choice: Choice): Form {
  const { seats, order } = ranked;
  const row = rowOf(names.seen, choice.leaves) + FREE;
  const { out, pass } = clearOf(names.count);
  const hung = seats.map((seat) => hungOf(seat, names, choice));
  const beside = hung.map((all): Reach => {
    const far = (at: 0 | 1, side: "before" | "after") => {
      const there = all.filter((name) => name.side === side);
      const widest = largestOf(there.map(({ wide }) => wide[at]));
      return there.length === 0 ? pass : out + widest + FREE;
    };
    return [far(0, "before"), far(1, "after")];
  });
  const own = seats.map(({ nodes: [node] }) => {
    const name = nameOf(names, choice, node, choice.inner, "after");
    return { ...name, wide: [BESIDE, BESIDE + name.width + FREE] as const };
  });
  // By rank, how far down leaves hang there
  const deep = order.map((_, rank) =>
    largestOf(
      ownIn(ranked, rank - 1).flatMap((i) => hung[i].map(({ down }) => down)),
    ),
  );
  const room = (index: number, rank: number): Reach => {
    if (rank === seats[index].own) return own[index].wide;
    return rank > seats[index].own ? beside[index] : [pass, pass];
  };
  return {
    channel: 24,
    straight: 12,
    gap: (from, to, rank) => room(from, rank)[1] + room(to, rank)[0],
    depth: (rank) => [HIGH, HIGH + row * deep[rank]],
    put(index, aside, { along, times }) {
      const next = seats[index].own + 1;
      return [
        { ...own[index], along: along[next - 1], aside },
        ...hung[index].map(({ down, ...name }) => {
          const at = along[next] + row * down * times[next];
          return {
            ...name,
            along: at,
            aside: aside + (name.side === "after" ? out : -out),
            hook: [at - RADIUS - 2, at] as const,
          };
        }),
      ];
    },
  };
}
