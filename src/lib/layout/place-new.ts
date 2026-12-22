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

// The first place around `anchor` with room, on circles of 6, 12, 18… places, looking first away from the middle
function besides(
  anchor: Place,
  middle: Place,
  gap: number,
  taken: Places,
): Place {
  const away = Math.atan2(anchor.y - middle.y, anchor.x - middle.x);
  const others = [...taken.values()];
  const free = (place: Place) =>
    others.every((other) => distance(place, other) > gap / 2);
  for (let ring = 1; ; ring += 1) {
    const found = onCircle(anchor, ring * gap, 6 * ring, away).find(free);
    if (found) return found;
  }
}

/**
 * The places of all nodes of the data when some have one. Those stay. A new node goes near a neighbour that has a
 * place, or near one that got its own so; what hangs on nothing goes in rows below the rest.
 */
export function placeNew(data: GraphData, before: Places): Places {
  const near = neighbours(data);
  const places = new Map([...before].filter(([id]) => near.has(id)));
  const kept = [...places.values()];
  const gap = 0.35 * scale(data, places);
  const mean = (values: number[]) =>
    values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1);
  const middle = {
    x: mean(kept.map((p) => p.x)),
    y: mean(kept.map((p) => p.y)),
  };

  // Grows while it is walked: a node placed here has neighbours too
  const queue = [...places.keys()];
  for (const id of queue)
    for (const next of near.get(id)!)
      if (!places.has(next)) {
        places.set(next, besides(places.get(id)!, middle, gap, places));
        queue.push(next);
      }

  const rest = data.nodes.filter(({ id }) => !places.has(id));
  const all = [...places.values()];
  const corner = {
    x: lowest(all.map((p) => p.x)),
    y: lowest(all.map((p) => p.y)) - 2 * gap,
  };
  inRows(rest.length, corner, 2 * gap).forEach((place, index) =>
    places.set(rest[index].id, place),
  );
  return places;
}
