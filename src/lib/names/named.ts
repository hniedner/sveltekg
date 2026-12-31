// What the names of a graph are placed by, and where they stand then.
import type { Named } from "./candidates.ts";
import type { Spot } from "./spots.ts";
import type { Phase } from "./swell.ts";
import type { Mark, Things, Way } from "./under.ts";

// A zoom that is told again may have other last digits
export const NEARLY = 1 + 1e-6;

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
  /** What covers the nodes that are boxes */
  readonly covers?: readonly Mark[];
  /** The same as things that a name may lie over, if they have been put together already */
  readonly things?: Things;
}

/** Zooms, in pixels to a unit of the graph */
export interface Zooms {
  readonly far: number;
  /** Where the whole graph is seen */
  readonly whole: number;
  /** How nodes grow from the one to the other */
  readonly phases: readonly Phase[];
}

/** A name as it was placed before, if it shows further away than this zoom: it is cut there */
export const shortBefore = (
  it: Standing | undefined,
  zoom: number,
): Standing | undefined => (it && it.from < zoom ? it : undefined);

/** As a name stood where it showed first */
export const firstOf = ({ kept }: Name): Standing | undefined =>
  kept?.short ?? kept;

/**
 * Whether a name makes way for another one, where the graph is whole at a zoom. If it was there it stays, but for one that
 * is to be there in any case
 */
export function givesWay(it: Name, other: Name, whole: number): boolean {
  if (other.marked && !it.marked) return true;
  return !isThere(it, whole) && it.rank > other.rank;
}

/** Whether a name was there at a zoom, and not only closer or where its node was singled out */
export const isThere = (name: Name, zoom: number): boolean =>
  (firstOf(name)?.from ?? Infinity) <= zoom * NEARLY;
