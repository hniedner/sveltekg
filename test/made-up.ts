// Made-up graphs of several shapes and any size, with names of made-up things. The same for the same size.
import type { GraphData } from "../src/lib/data.ts";
import type { GraphEdge } from "../src/lib/types.ts";
import { random } from "./graphs.ts";

const FIRST = ["amber", "brass", "cedar", "dune", "ember", "flint", "glass"];
const SECOND = ["kettle", "lantern", "anchor", "bellows", "compass", "drum"];
const MORE = ["of the north", "with two handles", "for long journeys"];

// Each its own, most of two words, some much longer
const nameOf = (i: number): string =>
  [
    FIRST[i % FIRST.length],
    SECOND[i % SECOND.length],
    ...(i % 5 === 0 ? [MORE[i % MORE.length]] : []),
    String(i),
  ].join(" ");

const dataOf = (size: number, edges: readonly GraphEdge[]): GraphData => ({
  nodes: Array.from({ length: size }, (_, i) => ({
    id: `n${i}`,
    label: nameOf(i),
  })),
  edges,
});

const link = (from: number, to: number, type = "is_a"): GraphEdge => ({
  source: `n${from}`,
  target: `n${to}`,
  type,
});

const after = (size: number, from: number) =>
  Array.from({ length: size - from }, (_, i) => i + from);

// `n0` in the middle under two that stand one over the other, all others round it, by three relations
function centred(size: number): GraphData {
  const types = ["is_a", "part_of", "uses"];
  return dataOf(size, [
    link(0, 1),
    link(1, 2),
    ...after(size, 3).map((i) => link(i, 0, types[i % types.length])),
  ]);
}

// Each under one of the first few, so that families are very wide
const wide = (size: number): GraphData =>
  dataOf(
    size,
    after(size, 1).map((i) => link(i, Math.floor((i - 1) / 12))),
  );

// Three long chains from one root
const deep = (size: number): GraphData =>
  dataOf(
    size,
    after(size, 1).map((i) => link(i, Math.max(0, i - 3))),
  );

// A tree in which every seventh node has a second parent
function twoParents(size: number): GraphData {
  const next = random(size);
  return dataOf(
    size,
    after(size, 1).flatMap((i) => {
      const first = Math.floor((i - 1) / 4);
      const second = Math.floor(next() * i);
      const own = [link(i, first)];
      return i % 7 === 0 && second !== first ? [...own, link(i, second)] : own;
    }),
  );
}

// Three edges to a node, with circles and no order
function dense(size: number): GraphData {
  const next = random(size);
  return dataOf(
    size,
    after(size, 1).flatMap((i) => [
      link(i, Math.floor(next() * i), "near"),
      link(i, Math.floor(next() * size), "near"),
      link(Math.floor(next() * size), i, "near"),
    ]),
  );
}

export const SHAPES = { centred, wide, deep, twoParents, dense };
export type ShapeName = keyof typeof SHAPES;

export const VIEWS = {
  wide: { width: 1280, height: 720 },
  middle: { width: 820, height: 560 },
  narrow: { width: 390, height: 480 },
} as const;
export type ViewName = keyof typeof VIEWS;
