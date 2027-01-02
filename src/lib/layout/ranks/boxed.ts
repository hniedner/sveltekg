// Ranks side by side in a graph with boxes: each box has the room that it takes, and begins where its rank does. Lines go
// up and down only between the ranks, and come to a box at the middle of its side.
import { RADIUS } from "../seen.js";
import { BEFORE } from "./beside.js";
import {
  BESIDE,
  FREE,
  LINE,
  largestOf,
  ownIn,
  rowOf,
  STRAIGHT,
  type Form,
  type Put,
  type Ranked,
  type Reach,
  type Side,
} from "./form.js";
import { nameOf, type BoxSides, type Choice, type Names } from "./names.js";
import type { Seat } from "./seats.ts";

/** Between two boxes under the same one, and between others */
export const [NEAR, APART] = [8, 18];
/** Before a box a line runs straight, as the head of its arrow is there */
export const ARROW = 20;

interface Cell extends Omit<Put, "along" | "aside"> {
  /** How far up and down it reaches with its name */
  readonly high: Reach;
}

/** A box, which has its name in it */
export const inBox = (node: number, { w, h }: BoxSides): Cell => ({
  ...{ node, side: "over", lines: 1, width: w, kept: 1 },
  wide: [w / 2, w / 2],
  high: [h / 2, h / 2],
});

// As in ranks without a box (lying.ts)
function sideOf({ up, down }: Seat): Side {
  if (down.length === 0) return "after";
  return up.length === 0 ? "before" : "over";
}

/** A dot with its name at a side */
export function withName(
  names: Names,
  choice: Choice,
  node: number,
  side: Side,
): Cell {
  const isOver = side === "over";
  const { leaves, inner } = choice;
  const half = rowOf(names.seen, leaves) / 2;
  const over = RADIUS + inner * names.seen.line + FREE;
  return {
    ...nameOf(names, choice, node, isOver ? inner : leaves, side),
    high: isOver ? [over, rowOf(names.seen) / 2] : [half, half],
  };
}

const isUnderSame = ({ up: [a] }: Seat, { up: [b] }: Seat) =>
  a !== undefined && a === b;

/** Each node has a seat of its own */
export function boxed(ranked: Ranked, names: Names, choice: Choice): Form {
  const { seats, order } = ranked;
  const cells = seats.map((seat): Cell => {
    const [node] = seat.nodes;
    const box = names.boxes?.[node];
    return box ? inBox(node, box) : withName(names, choice, node, sideOf(seat));
  });
  // How far all of a rank begins before the dots in it: its boxes begin there too
  const starts = order.map((_, rank) => {
    const there = ownIn(ranked, rank).map((index) => cells[index]);
    return largestOf(there.map(({ wide }) => wide[0]));
  });
  const before = order.map((_, rank) =>
    ownIn(ranked, rank).some((index) => seats[index].isBeside) ? BEFORE : ARROW,
  );
  const shiftOf = (index: number) => {
    const { node, wide } = cells[index];
    return names.boxes?.[node] ? wide[0] - starts[seats[index].own] : 0;
  };
  const room = (index: number, rank: number): Reach =>
    rank === seats[index].own ? cells[index].high : [LINE, LINE];
  return {
    channel: 56,
    straight: STRAIGHT,
    gap: (from, to, rank) =>
      room(from, rank)[1] +
      room(to, rank)[0] +
      (isUnderSame(seats[from], seats[to]) ? NEAR : APART),
    depth(rank) {
      const ends = ownIn(ranked, rank).map(
        (index) => shiftOf(index) + cells[index].wide[1],
      );
      return [starts[rank] + before[rank], largestOf(ends, BESIDE) + ARROW];
    },
    put: (index, aside, { along }) => [
      {
        ...cells[index],
        along: along[seats[index].own] + shiftOf(index),
        aside,
      },
    ],
  };
}
