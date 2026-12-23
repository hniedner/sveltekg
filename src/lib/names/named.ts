// What the names of a graph are placed by, and where they stand then.
import type { Named } from "./candidates.ts";
import type { Spot } from "./spots.ts";
import type { Phase } from "./swell.ts";
import type { Mark, Way } from "./under.ts";

export interface Name extends Named {
  readonly x: number;
  readonly y: number;
  /** It never waits for a name whose rank is a higher number */
  readonly rank: number;
  /** Where it stood before the graph changed */
  readonly kept?: Standing | undefined;
}

/** Where a name stands and from which zoom it shows; Infinity: only where its node is singled out */
export interface Standing extends Spot {
  readonly from: number;
  readonly ground: boolean;
  /** Further away than that it is written like this: it is cut there */
  readonly short?: Standing | undefined;
}

export interface Graph {
  /** The most important first */
  readonly names: readonly Name[];
  readonly ways: readonly Way[];
  readonly marks: readonly Mark[];
}

/** Zooms, in pixels to a unit of the graph */
export interface Zooms {
  readonly far: number;
  /** Where the whole graph is seen */
  readonly whole: number;
  /** How nodes grow from the one to the other */
  readonly phases: readonly Phase[];
}

/** Whether a name makes way for another one. Where it was it stays, but for one that is to be there in any case */
export const givesWay = (it: Name, other: Name): boolean =>
  (other.marked && !it.marked) || (!it.kept && it.rank > other.rank);
