import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { neighbours, onCircle, type Places } from "./place.js";

// Between two rings, and at least between two nodes of one
const GAP = 120;
const ROOM = 60;

// The groups from the inside out, each evenly on its ring; a first group of one node in the middle
function onRings(groups: readonly (readonly string[])[]): Places {
  const places = new Map<string, { x: number; y: number }>();
  let radius = groups[0]?.length === 1 ? -GAP : -GAP / 2;
  for (const ids of groups) {
    const needed = ids.length === 1 ? 0 : (ids.length * ROOM) / (2 * Math.PI);
    radius = Math.max(radius + GAP, needed);
    onCircle({ x: 0, y: 0 }, radius, ids.length).forEach((place, index) =>
      places.set(ids[index], place),
    );
  }
  return places;
}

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

/** Rings by the number of steps from the centre, edges taken either way; what cannot be reached on one more */
export function radial(data: GraphData, { center }: LayoutOptions): Places {
  const near = neighbours(data);
  const reached = new Set<string>();
  const groups: string[][] = [];
  let ring = centre(data, center, near);
  while (ring.length > 0) {
    ring.forEach((id) => reached.add(id));
    groups.push(ring);
    const next = ring.flatMap((id) => near.get(id)!);
    ring = [...new Set(next)].filter((id) => !reached.has(id));
  }
  const rest = data.nodes.map(({ id }) => id).filter((id) => !reached.has(id));
  return onRings(rest.length > 0 ? [...groups, rest] : groups);
}

/** Rings by the number of edges, the most in the middle */
export function concentric(data: GraphData): Places {
  const byCount = new Map<number, string[]>();
  for (const [id, { length }] of neighbours(data))
    byCount.set(length, [...(byCount.get(length) ?? []), id]);
  const counts = [...byCount.keys()].sort((a, b) => b - a);
  return onRings(counts.map((count) => byCount.get(count)!));
}
