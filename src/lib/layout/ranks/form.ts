// What the two ways to draw ranks have in common: side by side, with names in columns, and one below the other.
import { RADIUS, type Seen } from "../seen.js";
import type { Lines } from "../drawn.ts";
import type { Order } from "./order.ts";
import type { Seat } from "./seats.ts";

/** How far something reaches to both sides of a place */
export type Reach = readonly [before: number, after: number];

/** Where the room for a name is: over its node, or beyond it against or along the ranks or the line of writing */
export type Side = "over" | "before" | "after";

/** A node in its place */
export interface Put {
  readonly node: number;
  /** Along the ranks, from the first to the last, and aside */
  readonly along: number;
  readonly aside: number;
  readonly side: Side;
  /** The name has room in so many lines of so many pixels */
  readonly lines: Lines;
  readonly width: number;
  /** How much of the name that is, from 0 to 1 */
  readonly kept: number;
  /** How far it and its name reach to the left and to the right, where the edges lead there or up */
  readonly wide: Reach;
  /** Where the edge to it goes over, along the ranks, if not between the ranks */
  readonly hook?: readonly [from: number, to: number];
  /** How far it reaches up and down, where a graph has boxes */
  readonly high?: Reach;
}

/** The seats and their order in each rank */
export interface Ranked {
  readonly seats: readonly Seat[];
  readonly order: Order;
}

/** The seats of a rank itself, without the lines that run through it */
export const ownIn = ({ seats, order }: Ranked, rank: number) =>
  (order[rank] ?? []).filter((index) => seats[index].own === rank);

/** Where the ranks are along */
export interface Rungs {
  readonly along: readonly number[];
  /** By rank: what stands in it is so many times as far apart along */
  readonly times: readonly number[];
}

export interface Form {
  /** From one seat to the next in a rank */
  gap(this: void, from: number, to: number, rank: number): number;
  /** What all of a rank takes along */
  depth(this: void, rank: number): Reach;
  /** Between two ranks, for edges that go far aside there, and where all run straight */
  readonly channel: number;
  readonly straight: number;
  /** The nodes of a seat that is there */
  put(this: void, seat: number, aside: number, rungs: Rungs): Put[];
}

/** From each seat of a rank to the next */
export const gapsIn = (
  { gap }: Form,
  rank: readonly number[],
  number: number,
) => rank.slice(1).map((to, i) => gap(rank[i], to, number));

/** Between a node and its name, and around it */
export const FREE = 4;
/** From one row of names of so many lines to the next */
export const rowOf = ({ line }: Seen, lines = 1) => lines * line + FREE;
/** What an edge that runs through a rank keeps free to each side */
export const LINE = 6;
/** Along the ranks from a node, where its edges run straight: the head of an arrow is there */
export const HEAD = RADIUS + 12;
/** Beside a node */
export const BESIDE = RADIUS + FREE;
/** Between two ranks where all edges run straight */
export const STRAIGHT = 24;
/** Between leaves that different relations hold */
export const PAUSE = 10;

export const largestOf = (values: readonly number[], least = 0): number =>
  values.reduce((a, b) => Math.max(a, b), least);

/** The least and the largest */
export const endsOf = (values: readonly number[]): Reach => [
  values.reduce((a, b) => Math.min(a, b), Infinity),
  largestOf(values, -Infinity),
];

export const sumOf = (values: readonly number[]): number =>
  values.reduce((a, b) => a + b, 0);
