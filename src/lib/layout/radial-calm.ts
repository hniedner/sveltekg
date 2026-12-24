// How rings stay as they are while their graph grows.
import type { Place } from "./place.ts";
import type { Rings } from "./radial-needs.js";
import { middleOf } from "./radial-steady.js";

/** Where each node stood, by its number */
export type Stood = readonly (Place | undefined)[];

// Between all pushed one way and all pushed the other
const SHARES = [0.5, 0, 0.25, 0.75, 1];

/** How far out each ring stood, as most of its nodes did; 0 for a new one */
export const stoodRadii = ({ starts }: Rings, stood: Stood): number[] =>
  starts
    .slice(1)
    .map((end, ring) =>
      middleOf(
        stood
          .slice(starts[ring], end)
          .flatMap((place) => (place ? Math.hypot(place.x, place.y) : [])),
      ),
    );

// The node with the most new children, if any has some: the picture is moved so that it stays (growth.ts)
function openedIn({ parents }: Rings, stood: Stood): number | undefined {
  const added = new Map<number, number>();
  let [best, most]: [number | undefined, number] = [undefined, 0];
  parents.forEach((parent, node) => {
    if (!stood[parent] || stood[node]) return;
    const count = (added.get(parent) ?? 0) + 1;
    added.set(parent, count);
    if (count > most) [best, most] = [parent, count];
  });
  return best;
}

/** Of the places at some shares of the way those from which most nodes have moved least, once the opened one is back */
export function calmest(
  placesFor: (share: number) => readonly Place[],
  rings: Rings,
  stood: Stood,
): readonly Place[] {
  let best = placesFor(0.5);
  const opened = openedIn(rings, stood);
  if (opened === undefined) return best;
  const from = stood[opened]!;
  let least = Infinity;
  for (const share of SHARES) {
    const places = placesFor(share);
    const to = places[opened];
    const [x, y] = [to.x - from.x, to.y - from.y];
    const moves = stood.flatMap((was, node) => {
      const { x: right, y: up } = places[node];
      return was ? Math.hypot(right - x - was.x, up - y - was.y) : [];
    });
    const moved = middleOf(moves);
    if (moved < least) [best, least] = [places, moved];
  }
  return best;
}
