// How a graph that has grown or shrunk is laid out again around what the user looks at.
import type { GraphData } from "../data.ts";
import { neighbours, type Place, type Places } from "./place.js";

// By node of `data` that is in `other` too: how many of its neighbours are not
function strangers(data: GraphData, other: GraphData): Map<string, number> {
  const known = new Set(other.nodes.map(({ id }) => id));
  return new Map(
    [...neighbours(data)]
      .filter(([id]) => known.has(id))
      .map(([id, near]) => [
        id,
        [...new Set(near)].filter((next) => !known.has(next)).length,
      ]),
  );
}

// The node that was expanded, or else collapsed: of those that were there before, the one with the most new neighbours,
// or else the one that has lost the most; of several the first in the data. Undefined when none has any
function anchorOf(before: GraphData, data: GraphData): string | undefined {
  const gained = strangers(data, before);
  const lost = strangers(before, data);
  const most = (counts: ReadonlyMap<string, number>) =>
    data.nodes.reduce<string | undefined>((best, { id }) => {
      const count = counts.get(id) ?? 0;
      const most = best === undefined ? 0 : counts.get(best)!;
      return count > most ? id : best;
    }, undefined);
  return most(gained) ?? most(lost);
}

const middleOf = (places: readonly Place[]): Place => ({
  x: places.reduce((sum, { x }) => sum + x, 0) / places.length,
  y: places.reduce((sum, { y }) => sum + y, 0) / places.length,
});

// The places moved as a whole, so that the nodes `ids` have their middle where it was, or there
function shifted(
  places: Places,
  before: Places,
  ids: readonly string[],
  to = middleOf(ids.map((id) => before.get(id)!)),
): Map<string, Place> {
  const from = middleOf(ids.map((id) => places.get(id)!));
  return new Map(
    [...places].map(([id, { x, y }]) => [
      id,
      { x: x + to.x - from.x, y: y + to.y - from.y },
    ]),
  );
}

/** What was drawn before */
interface Before {
  readonly data: GraphData;
  /** Of nodes that came since too, where the answer of a layout was awaited */
  readonly positions: Places;
}

/** Where the nodes stood from the origin of their layout, without those that were dragged */
export const fromOrigin = (
  positions: Places,
  origin: Place,
  dragged: Places,
): Places =>
  new Map(
    [...positions]
      .filter(([id]) => !dragged.has(id))
      .map(([id, { x, y }]) => [id, { x: x - origin.x, y: y - origin.y }]),
  );

/** Where the origin of a layout is once its places were moved as a whole, but for the dragged nodes */
export function originOf(
  places: Places,
  moved: Places,
  dragged: Places,
): Place {
  const id = [...places.keys()].find((each) => !dragged.has(each));
  if (id === undefined) return { x: 0, y: 0 };
  const [from, to] = [places.get(id)!, moved.get(id)!];
  return { x: to.x - from.x, y: to.y - from.y };
}

/** What a reader looks at, in a graph of boxes: rows of text, which are to stay where they are read */
export interface Looked {
  /** By id, the one node that a node stands under, and that it stood under before the change */
  readonly parents: ReadonlyMap<string, string>;
  readonly stood: ReadonlyMap<string, string>;
  /** Whether a node was in view before the change */
  readonly isSeen: (id: string) => boolean;
}

// Where the parent goes when nothing of what was in view is left: beside the rows that were, or over them
function toSeen(parent: Place, gone: Place): Place {
  const isBelow = Math.abs(gone.y - parent.y) > Math.abs(gone.x - parent.x);
  return isBelow ? { x: parent.x, y: gone.y } : { x: gone.x, y: parent.y };
}

// Those under a parent that stand before the first one that came or went: what comes after them moves none of them
function firstUnder(
  parent: string,
  before: GraphData,
  now: GraphData,
  { parents, stood }: Looked,
): readonly string[] {
  const under = ({ nodes }: GraphData, by: ReadonlyMap<string, string>) =>
    nodes.map(({ id }) => id).filter((id) => by.get(id) === parent);
  const [last, next] = [under(before, stood), under(now, parents)];
  const changed = next.findIndex((id, i) => id !== last[i]);
  return changed < 0 ? next : next.slice(0, changed);
}

// The node that stays, and where, as `parent` got or lost some: of what the reader sees and is there before and after the
// last one under it that stands before all that came or went, or the parent, or the last one under it, or of all
function steadyOf(
  parent: string,
  before: Before,
  data: GraphData,
  looked: Looked,
  dragged: Places,
): readonly [id: string, at: Place] {
  const { positions } = before;
  const { parents, isSeen } = looked;
  const isOld = ({ id }: { readonly id: string }) =>
    positions.has(id) && !dragged.has(id) && isSeen(id);
  const seen = data.nodes.filter(isOld).map(({ id }) => id);
  const first = new Set(firstUnder(parent, before.data, data, looked));
  const id = [
    ...seen,
    ...seen.filter((id) => parents.get(id) === parent),
    ...seen.filter((id) => id === parent),
    ...seen.filter((id) => first.has(id)),
  ].at(-1);
  if (id !== undefined) return [id, positions.get(id)!];
  const at = positions.get(parent)!;
  const gone = before.data.nodes.find(isOld);
  return [parent, gone ? toSeen(at, positions.get(gone.id)!) : at];
}

/**
 * The places of a new layout, moved so that the node that was expanded or collapsed stays, or else the nodes `center`, or
 * else the middle of the nodes that were there. With `looked` the rows that were in view stay in place of the node that was expanded. Dragged nodes stay in any case, and count for the middle only where there is no other.
 */
export function around(
  places: Places,
  before: Before,
  data: GraphData,
  dragged: Places,
  center: readonly string[],
  looked?: Looked,
): Map<string, Place> {
  const anchor = anchorOf(before.data, data);
  const stood = [...places.keys()].filter((id) => before.positions.has(id));
  const first = new Set(before.data.nodes.map(({ id }) => id));
  const old = stood.filter((id) => first.has(id));
  // All of the first may have gone while an answer was awaited
  const kept = old.length > 0 ? old : stood;
  const free = kept.filter((id) => !dragged.has(id));
  const steady = center.filter((id) => free.includes(id));
  const middle = [steady, free, kept].find(({ length }) => length > 0)!;
  const [id, at] =
    anchor !== undefined && looked
      ? steadyOf(anchor, before, data, looked, dragged)
      : [anchor];
  const ids = id === undefined ? middle : [id];
  const moved = shifted(places, before.positions, ids, at);
  dragged.forEach((place, id) => moved.set(id, place));
  return moved;
}

/**
 * Where a movement to the new places starts: a node that was there where it stood, a new one where its neighbour starts,
 * and one that hangs on nothing at its place
 */
export function startsOf(
  data: GraphData,
  before: Places,
  places: Places,
): Map<string, Place> {
  const near = neighbours(data);
  const starts = new Map([...before].filter(([id]) => near.has(id)));
  // Grows while it is walked
  for (const [id, place] of starts)
    for (const next of near.get(id)!)
      if (!starts.has(next)) starts.set(next, place);
  return new Map(
    [...places].map(([id, place]) => [id, starts.get(id) ?? place]),
  );
}

/** A place on the way, which begins and ends slowly, as a glide of the view does */
export function between(from: Place, to: Place, share: number): Place {
  const eased = share < 0.5 ? 2 * share ** 2 : 1 - 2 * (1 - share) ** 2;
  return {
    x: from.x + (to.x - from.x) * eased,
    y: from.y + (to.y - from.y) * eased,
  };
}
