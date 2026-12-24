import type { GraphData } from "../data.ts";
import {
  inRows,
  neighbours,
  onCircle,
  type Place,
  type Places,
} from "./place.js";

const distance = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y);
const lowest = (values: number[]) =>
  values.reduce((a, b) => Math.min(a, b), values[0] ?? 0);

// Enough nodes to tell a graph's spacing by
const SAMPLE = 200;

// Squared, and by a plain loop: it is measured in each frame while a graph settles
function toNearest(place: Place, all: readonly Place[]): number {
  let least = Infinity;
  for (const other of all) {
    const away = (other.x - place.x) ** 2 + (other.y - place.y) ** 2;
    if (away < least && other !== place) least = away;
  }
  return least;
}

/** What lies between a node and the one nearest to it, usually or for a lower `share` of nodes; 0 where no two stand apart */
export function usualDistance(
  places: { values(): Iterable<Place> },
  share = 0.5,
): number {
  const all = [...places.values()];
  if (all.length < 2) return 0;
  const step = Math.ceil(all.length / SAMPLE);
  const nearest = all
    .filter((_, index) => index % step === 0)
    .map((place) => toNearest(place, all))
    .sort((a, b) => a - b);
  return Math.sqrt(nearest[Math.floor(nearest.length * share)]);
}

/**
 * The distance for new nodes around one that is there: somewhat less than half of the usual one. The length of an edge
 * would not do: the edges of a node with many children are long.
 */
export const usualGap = (places: Places): number =>
  0.45 * (usualDistance(places) || 1);

// Places around `anchor`, on circles of 6, 12, 18… places, looking first away from the middle
function* around(
  anchor: Place,
  middle: Place,
  gap: number,
): Generator<Place, never> {
  const away = Math.atan2(anchor.y - middle.y, anchor.x - middle.x);
  for (let ring = 1; ; ring += 1)
    yield* onCircle(anchor, ring * gap, 6 * ring, away);
}

const mean = (values: number[]) =>
  values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1);

// A square and its neighbours
const AROUND = [-1, 0, 1].flatMap((right) =>
  [-1, 0, 1].map((up) => [right, up] as const),
);

/** The places taken so far, in the order they were. No other place is free within `room` of one */
class Taken {
  readonly places: Map<string, Place>;
  readonly #list: Place[] = [];
  readonly #room: number;
  // By squares as wide as the room, so that only those around a spot are looked at
  readonly #squares = new Map<string, Place[]>();

  constructor(places: Iterable<[string, Place]>, room: number) {
    this.places = new Map(places);
    this.#room = room;
    this.places.forEach((place) => this.#add(place));
  }

  put(id: string, place: Place): void {
    this.places.set(id, place);
    this.#add(place);
  }

  #squareOf({ x, y }: Place): [number, number] {
    return [Math.floor(x / this.#room), Math.floor(y / this.#room)];
  }

  #add(place: Place): void {
    this.#list.push(place);
    const key = String(this.#squareOf(place));
    this.#squares.set(key, [...(this.#squares.get(key) ?? []), place]);
  }

  #isFree(spot: Place): boolean {
    const [column, row] = this.#squareOf(spot);
    return !AROUND.some(([right, up]) =>
      this.#squares
        .get(String([column + right, row + up]))
        ?.some((other) => distance(spot, other) <= this.#room),
    );
  }

  /**
   * The first free one. Each place takes less than eight spots, so there is one unless the numbers are too coarse to
   * tell the spots apart: then it is the last that was tried
   */
  firstFree(spots: Generator<Place, never>): Place {
    let spot = spots.next().value;
    for (let left = 8 * this.#list.length; left > 0; left -= 1) {
      if (this.#isFree(spot)) return spot;
      spot = spots.next().value;
    }
    return spot;
  }

  all(axis: "x" | "y"): number[] {
    return this.#list.map((place) => place[axis]);
  }
}

// Places the neighbours of the nodes that have a place, then theirs
function spread(
  taken: Taken,
  near: ReadonlyMap<string, readonly string[]>,
  gap: number,
): void {
  const middle = { x: mean(taken.all("x")), y: mean(taken.all("y")) };
  // Grows while it is walked
  const queue = [...taken.places.keys()];
  for (const id of queue) {
    // One walk around the node for all its neighbours: a place once taken stays so
    const spots = around(taken.places.get(id)!, middle, gap);
    for (const next of near.get(id)!)
      if (!taken.places.has(next)) {
        taken.put(next, taken.firstFree(spots));
        queue.push(next);
      }
  }
}

/**
 * The places of all nodes of the data when some have one. Those stay. A new node goes near a neighbour that has a
 * place, or near one that got its own so; what hangs on nothing goes in rows below the rest. A graph that grows again
 * and again is given the gap of its last layout: measured anew each time it would shrink with every step.
 */
export function placeNew(
  data: GraphData,
  before: Places,
  gap = usualGap(before),
): Places {
  const near = neighbours(data);
  const taken = new Taken(
    [...before].filter(([id]) => near.has(id)),
    gap / 2,
  );
  spread(taken, near, gap);
  const rest = data.nodes.filter(({ id }) => !taken.places.has(id));
  const corner = {
    x: lowest(taken.all("x")),
    y: lowest(taken.all("y")) - 2 * gap,
  };
  inRows(rest.length, corner, 2 * gap).forEach((place, index) =>
    taken.put(rest[index].id, place),
  );
  return taken.places;
}
