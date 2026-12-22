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
const span = (values: number[]) =>
  -lowest(values.map((value) => -value)) - lowest(values);

// The scale of what is placed: the median length of its edges; without edges the usual distance in a square of its
// size; for a single node 1
function scale({ edges }: GraphData, placed: Places): number {
  const lengths = edges
    .flatMap(({ source, target }) => {
      const [from, to] = [placed.get(source), placed.get(target)];
      return from && to && source !== target ? [distance(from, to)] : [];
    })
    .sort((a, b) => a - b);
  const all = [...placed.values()];
  const side = Math.max(span(all.map((p) => p.x)), span(all.map((p) => p.y)));
  return (
    lengths[Math.floor(lengths.length / 2)] ||
    side / Math.sqrt(placed.size) ||
    1
  );
}

/** The distance for new nodes around one that is there */
export const usualGap = (data: GraphData, places: Places): number =>
  0.35 * scale(data, places);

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

/** The places taken so far, in the order they were */
class Taken {
  readonly places: Map<string, Place>;
  readonly #list: Place[];

  constructor(places: Iterable<[string, Place]>) {
    this.places = new Map(places);
    this.#list = [...this.places.values()];
  }

  put(id: string, place: Place): void {
    this.places.set(id, place);
    this.#list.push(place);
  }

  /** The first of the places with no other within `room` */
  firstFree(spots: Generator<Place, never>, room: number): Place {
    let spot = spots.next().value;
    while (this.#list.some((other) => distance(spot, other) <= room))
      spot = spots.next().value;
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
        taken.put(next, taken.firstFree(spots, gap / 2));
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
  gap = usualGap(data, before),
): Places {
  const near = neighbours(data);
  const taken = new Taken([...before].filter(([id]) => near.has(id)));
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
