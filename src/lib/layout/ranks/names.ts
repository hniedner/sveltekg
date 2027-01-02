// How much room names take, on one line or folded into more.
import { foldOf } from "../../names/spots.js";
import type { Lines } from "../drawn.ts";
import { RADIUS, type Seen } from "../seen.js";
import { BESIDE, largestOf, type Reach, type Side } from "./form.js";

/** The sides of a box, in pixels at 1:1 */
export interface BoxSides {
  readonly w: number;
  readonly h: number;
}

/** What names are measured by, by the number of their node */
export interface Names {
  readonly seen: Seen;
  /** Of the nodes in the whole graph */
  readonly count: number;
  /** All of a name, on so many lines as even as may be */
  readonly wide: (node: number, lines: Lines) => number;
  /** The nodes that are boxes, where there are any: the graph is drawn to scale then */
  readonly boxes?: readonly (BoxSides | undefined)[] | undefined;
}

/** How the names of a graph are laid out */
export interface Choice {
  /** Groups of more leaves stand in two columns */
  readonly most: number;
  /** Of names over their nodes, and in ranks that lie one below the other */
  readonly inner: Lines;
  /** Of names beside leaves */
  readonly leaves: Lines;
  /** What is wider is cut */
  readonly widest: number;
}

export function namesOf(labels: readonly string[], seen: Seen): Names {
  const widths: number[][] = [[], [], []];
  // On fewer lines where it has fewer words
  const fold = (label: string, lines: Lines) =>
    foldOf(label, seen, lines) ?? foldOf(label, seen, 2) ?? [label];
  const wide = (node: number, lines: Lines) =>
    (widths[lines - 1][node] ??= largestOf(
      fold(labels[node], lines).map(seen.width),
    ));
  return { seen, count: labels.length, wide };
}

// How far a node reaches to the left and to the right with its name
const WIDE: Record<Side, (width: number) => Reach> = {
  over: (width) => [width / 2, width / 2],
  before: (width) => [BESIDE + width, RADIUS],
  after: (width) => [RADIUS, BESIDE + width],
};

/** A name in its room */
export function nameOf(
  { wide }: Names,
  { widest }: Choice,
  node: number,
  lines: Lines,
  side: Side,
) {
  const all = wide(node, lines);
  const width = Math.min(widest, all);
  // Half of it when it is cut at all
  const kept =
    all <= widest ? 1 : Math.min(1, (lines * width) / wide(node, 1)) / 2;
  return { node, side, lines, width, kept, wide: WIDE[side](width) };
}
