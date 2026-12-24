import type { GraphData } from "../data.ts";
import { neighbours, onCircle, type Place, type Places } from "./place.js";

// Between two rings, and at least between two nodes of one
export const GAP = 120;
export const ROOM = 60;

// Where rings are larger than their nodes need them they also stand further from each other, by these parts of what they
// are too large: of the usual distance and of the ring. Between two large rings close together lines would run along them
const [WIDER, STEEPER] = [0.3, 0.05];

/**
 * The radius of each ring, from the inside out, by how many nodes it has; a first one of one node is in the middle.
 * `size`: how many times as large as its nodes need it a ring is at least
 */
export function radiiOf(counts: readonly number[], size = 1): number[] {
  const more = size - 1;
  const gap = GAP * (1 + WIDER * more);
  let radius = counts[0] === 1 ? -gap : -gap / 2;
  return counts.map((count) => {
    const needed = count === 1 ? 0 : (size * count * ROOM) / (2 * Math.PI);
    const steep = STEEPER * more * Math.max(0, Math.min(radius, needed));
    radius = Math.max(radius + gap + steep, needed);
    return radius;
  });
}

const evenly = (ids: readonly string[], radius: number): [string, Place][] =>
  onCircle({ x: 0, y: 0 }, radius, ids.length).map((place, index) => [
    ids[index],
    place,
  ]);

/** The nodes in the middle of `radial` */
export function centre(
  data: GraphData,
  wanted: readonly string[] = [],
  near: ReadonlyMap<string, readonly string[]> = neighbours(data),
): string[] {
  const known = [...new Set(wanted)].filter((id) => near.has(id));
  if (known.length > 0 || data.nodes.length === 0) return known;
  const count = (id: string) => near.get(id)!.length;
  const ids = data.nodes.map(({ id }) => id);
  return [ids.reduce((best, id) => (count(id) > count(best) ? id : best))];
}

/** Rings by the number of edges, the most in the middle */
export function concentric(data: GraphData): Places {
  const byCount = new Map<number, string[]>();
  for (const [id, { length }] of neighbours(data))
    byCount.set(length, [...(byCount.get(length) ?? []), id]);
  const counts = [...byCount.keys()].sort((a, b) => b - a);
  const rings = counts.map((count) => byCount.get(count)!);
  const radii = radiiOf(rings.map(({ length }) => length));
  return new Map(rings.flatMap((ids, i) => evenly(ids, radii[i])));
}
