// What a layout says of a graph besides where its nodes stand.
import { edgeKeys, type GraphData } from "../data.js";
import type { GraphEdge } from "../types.ts";
import type { Line } from "./line.ts";
import type { Places } from "./place.ts";
import type { Sizes } from "./radial-size.ts";

/** On how many lines a name is written */
export type Lines = 1 | 2 | 3;

/** Where a layout has left room for a name: at a side of its node, in so many lines of so many pixels */
export interface NameRoom {
  readonly side: "right" | "left" | "above" | "below";
  readonly lines: Lines;
  readonly width: number;
  /** The name stands there or waits: at another side it would take the room of others, or make the picture smaller */
  readonly only?: boolean;
}

export interface Drawn {
  readonly places: Places;
  /** How each edge runs, in the order of the edges in the data */
  readonly lines: readonly Line[];
  /** By id, the one node that a node stands under in the picture */
  readonly parents: ReadonlyMap<string, string>;
  /** By id */
  readonly names: ReadonlyMap<string, NameRoom>;
  /** How far apart nodes may be taken to stand when it is told how large they are drawn, if not by how far they do */
  readonly apart?: number;
  /** For which boxes it has room (`Boxes` in seen.ts) */
  readonly boxes?: string | undefined;
  /** What a graph that grows keeps of the radial layout */
  readonly sizes?: Sizes;
}

/** What the drawing reads of an edge */
export interface Run {
  readonly line?: Line | undefined;
  /** Whether it joins a node to the one it stands under. Undefined where the layout knows of none */
  readonly isMain?: boolean | undefined;
}
export type RunOf = (edge: GraphEdge) => Run;

/**
 * By the ends of an edge, from the data that were laid out: later ones may have it as another object, elsewhere and
 * more often. Of several between the same ends the first has the line that a layout means for them
 */
export function runsOf(
  { edges }: GraphData,
  { lines = [], parents }: Partial<Drawn>,
): RunOf {
  const keyOf = edgeKeys();
  const byEnds = new Map<string, Line>();
  lines.forEach((line, i) => {
    const key = keyOf(edges[i]);
    if (!byEnds.has(key)) byEnds.set(key, line);
  });
  const isUnder = ({ source, target }: GraphEdge) =>
    parents?.get(source) === target || parents?.get(target) === source;
  return (edge) => ({
    line: byEnds.get(keyOf(edge)),
    isMain: parents && isUnder(edge),
  });
}
