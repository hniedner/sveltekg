// Ranks side by side, each a column as wide as its names. A name stands beyond its node where no edge leads, and over it
// where edges lead both ways: they run straight below it, and go up and down only between the columns.
import { RADIUS } from "../seen.js";
import {
  FREE,
  HEAD,
  LINE,
  largestOf,
  ownIn,
  PAUSE,
  rowOf,
  STRAIGHT,
  type Form,
  type Ranked,
  type Reach,
  type Side,
} from "./form.js";
import { nameOf, type Choice, type Names } from "./names.js";
import type { Seat } from "./seats.ts";

/** Where the names of a seat stand: at the left of roots, over what lies between, at the right of leaves */
function sideOf({ up, down }: Seat): Side {
  if (down.length === 0) return "after";
  return up.length === 0 ? "before" : "over";
}

const isLeafIn = (seat: Seat, rank: number) =>
  seat.own === rank && sideOf(seat) === "after";

// Many leaves that hang under the same nodes stand down one column and on down a second one, half a row lower, so that
// the edges to that run between the names of the first
function cellsOf(seat: Seat, names: Names, choice: Choice) {
  const { nodes } = seat;
  const side = sideOf(seat);
  const isParted = side === "after" && nodes.length > choice.most;
  const half = isParted ? Math.ceil(nodes.length / 2) : nodes.length;
  const lines = side === "over" ? choice.inner : choice.leaves;
  return nodes.map((node, i) => ({
    ...nameOf(names, choice, node, lines, side),
    isSecond: i >= half,
    down: i < half ? i : i - half + 0.5,
  }));
}

// What a rank takes along with its names, in its first column and in its second
function depthOf(all: ReturnType<typeof cellsOf>) {
  const widest = (at: 0 | 1, second: boolean) =>
    largestOf(
      all.map(({ wide, isSecond }) => (isSecond === second ? wide[at] : 0)),
    );
  const after = Math.max(HEAD, widest(1, false));
  const second = widest(1, true);
  const beyond = after + FREE + RADIUS;
  const depth: Reach = [
    Math.max(HEAD, widest(0, false)),
    second > 0 ? beyond + second : after,
  ];
  return { beyond, depth };
}

export function lying(ranked: Ranked, names: Names, choice: Choice): Form {
  const { seats, order } = ranked;
  const { seen } = names;
  const cells = seats.map((seat) => cellsOf(seat, names, choice));
  const row = rowOf(seen, choice.leaves);
  // From the middle of a group to its outermost
  const outer = cells.map(
    (all) => (row * largestOf(all.map(({ down }) => down))) / 2,
  );
  // Of a node with its name over it, before its line
  const above = RADIUS + choice.inner * seen.line + FREE;
  const room = (index: number, rank: number): Reach => {
    // The edges to a group run side by side
    const far = outer[index] + (rank === seats[index].own ? row / 2 : LINE);
    if (rank === seats[index].own && sideOf(seats[index]) === "over")
      return [above, rowOf(seen) / 2];
    return [far, far];
  };
  const depths = order.map((_, rank) =>
    depthOf(ownIn(ranked, rank).flatMap((index) => cells[index])),
  );
  return {
    channel: 56,
    straight: STRAIGHT,
    gap(from, to, rank) {
      const isPause =
        [from, to].every((index) => isLeafIn(seats[index], rank)) &&
        seats[from].held !== seats[to].held;
      return room(from, rank)[1] + room(to, rank)[0] + (isPause ? PAUSE : 0);
    },
    depth: (rank) => depths[rank].depth,
    put(index, aside, { along, times }) {
      const { own } = seats[index];
      const beyond = times[own] * depths[own].beyond;
      return cells[index].map(({ isSecond, down, ...name }) => ({
        ...name,
        along: along[own] + (isSecond ? beyond : 0),
        aside: aside + down * row - outer[index],
      }));
    },
  };
}
