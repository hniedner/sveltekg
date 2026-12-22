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

// The places moved as a whole, so that the nodes `ids` have their middle where it was
function shifted(
  places: Places,
  before: Places,
  ids: readonly string[],
): Map<string, Place> {
  const from = middleOf(ids.map((id) => places.get(id)!));
  const to = middleOf(ids.map((id) => before.get(id)!));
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

// By how much the places are to be turned about one point for the nodes `ids` to be as close as they can to where they
// stood about another (least squares)
function turnTo(
  ids: readonly string[],
  [places, now]: readonly [Places, Place],
  [before, then]: readonly [Places, Place],
): number {
  let along = 0;
  let across = 0;
  for (const id of ids) {
    const [place, stood] = [places.get(id)!, before.get(id)!];
    const [x, y] = [place.x - now.x, place.y - now.y];
    const [left, up] = [stood.x - then.x, stood.y - then.y];
    along += x * left + y * up;
    across += x * up - y * left;
  }
  return Math.atan2(across, along);
}

// The neighbours of the centre where they are the same as before: the first ring, which can stay exactly
function sameRing(
  before: GraphData,
  data: GraphData,
  center: readonly string[],
): string[] {
  const [then, now] = [before, data].map((each) => {
    const near = neighbours(each);
    return center.flatMap((id) => near.get(id) ?? []);
  });
  return String(then) === String(now) ? now : [];
}

/**
 * The places of a new radial layout turned about its centre, to stand as before: the layout says how the nodes stand to
 * each other, not which way is up. Dragged nodes do not count
 */
export function turned(
  places: Places,
  before: Before,
  data: GraphData,
  center: readonly string[],
  dragged: Places,
): Places {
  const { positions } = before;
  const known = center.filter((id) => positions.has(id));
  if (known.length === 0) return places;
  const isFree = (id: string) => positions.has(id) && !dragged.has(id);
  const ring = sameRing(before.data, data, center).filter(isFree);
  const middleIn = (all: Places) => middleOf(known.map((id) => all.get(id)!));
  const middle = middleIn(places);
  const angle = turnTo(
    ring.length > 0 ? ring : [...places.keys()].filter(isFree),
    [places, middle],
    [positions, middleIn(positions)],
  );
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return new Map(
    [...places].map(([id, place]) => {
      const [x, y] = [place.x - middle.x, place.y - middle.y];
      return [
        id,
        { x: middle.x + x * cos - y * sin, y: middle.y + x * sin + y * cos },
      ];
    }),
  );
}

/**
 * The places of a new layout, moved so that the node that was expanded or collapsed stays, or else the middle of the
 * nodes that were there. Dragged nodes stay in any case, and count for the middle only where there is no other.
 */
export function around(
  places: Places,
  before: Before,
  data: GraphData,
  dragged: Places,
): Map<string, Place> {
  const anchor = anchorOf(before.data, data);
  const stood = [...places.keys()].filter((id) => before.positions.has(id));
  const first = new Set(before.data.nodes.map(({ id }) => id));
  const old = stood.filter((id) => first.has(id));
  // All of the first may have gone while an answer was awaited
  const kept = old.length > 0 ? old : stood;
  const free = kept.filter((id) => !dragged.has(id));
  const middle = free.length > 0 ? free : kept;
  const moved = shifted(
    places,
    before.positions,
    anchor === undefined ? middle : [anchor],
  );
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
