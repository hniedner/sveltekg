import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { anglesOf, type Member, type Ring } from "./families.js";
import { neighbours, onCircle, type Place, type Places } from "./place.js";

// Between two rings, and at least between two nodes of one
const GAP = 120;
const ROOM = 60;

// The radius of each ring, from the inside out, by how many nodes it has; a first one of one node is in the middle
function radiiOf(counts: readonly number[]): number[] {
  let radius = counts[0] === 1 ? -GAP : -GAP / 2;
  return counts.map((count) => {
    const needed = count === 1 ? 0 : (count * ROOM) / (2 * Math.PI);
    radius = Math.max(radius + GAP, needed);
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

// The nodes that a ring reaches first, each with the one that does
function beyond(
  ring: Ring,
  near: ReadonlyMap<string, readonly string[]>,
  reached: Set<string>,
): Ring {
  const next: Member[] = [];
  ring.forEach(({ id: from }, parent) => {
    for (const id of near.get(from)!) {
      if (reached.has(id)) continue;
      reached.add(id);
      next.push({ id, parent });
    }
  });
  return next;
}

/**
 * Rings by the number of steps from the centre, edges taken either way, where children stand beside their parent; what
 * cannot be reached on one more
 */
export function radial(data: GraphData, { center }: LayoutOptions): Places {
  const near = neighbours(data);
  const rings: Ring[] = [];
  let ring: Ring = centre(data, center, near).map((id) => ({ id, parent: 0 }));
  const reached = new Set(ring.map(({ id }) => id));
  while (ring.length > 0) {
    rings.push(ring);
    ring = beyond(ring, near, reached);
  }
  if (rings.length === 0) return new Map();
  const rest = data.nodes.map(({ id }) => id).filter((id) => !reached.has(id));
  const radii = radiiOf([...rings, rest].map(({ length }) => length));
  const places = anglesOf(rings, radii, ROOM).flatMap((angles, i) =>
    angles.map((angle, index): [string, Place] => [
      rings[i][index].id,
      { x: radii[i] * Math.cos(angle), y: radii[i] * Math.sin(angle) },
    ]),
  );
  return new Map([...places, ...evenly(rest, radii[rings.length])]);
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
