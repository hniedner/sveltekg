// Which names show from further away than the whole graph, where they stand.
import { Crowd, type Reach } from "./crowd.js";
import type { Name, Standing, Zooms } from "./named.ts";
import type { Work } from "./parts.ts";
import type { Under } from "./under.ts";

const STEPS = 4;

/** Whether no node, no arrow head and, but for `most` under a name on a ground, no line is under it at a zoom and closer */
export function isClear(
  under: Under,
  index: number,
  spot: Standing,
  zoom: number,
  most: number,
): boolean {
  const look = { heads: true, beyond: 0, most: 0 };
  const [last] = under.until(index, [spot], zoom, look);
  const lines = spot.ground ? most : 0;
  return (
    last <= zoom &&
    (lines === Infinity ||
      under.linesUnder(index, spot, zoom, lines + 1, lines > 0) <= lines)
  );
}

/** Has each of the names that stand somewhere show from the furthest zoom on at which it is free */
export function* showFromAway(
  names: readonly Name[],
  standing: Map<number, Standing>,
  { far, whole, phases }: Zooms,
  reach: Reach,
  isFree: (index: number, spot: Standing, zoom: number) => boolean,
): Work {
  const steps = Array.from(
    { length: STEPS },
    (_, k) => far * (whole / far) ** (k / STEPS),
  );
  const crowds = steps.map((zoom) => new Crowd(zoom, reach, phases));
  for (const [index, name] of names.entries()) {
    const spot = standing.get(index);
    if (!spot) continue;
    yield;
    const box = { ...name, ...spot };
    const step = steps.findIndex(
      (zoom, k) =>
        isFree(index, spot, zoom) &&
        !crowds.slice(k).some((crowd) => crowd.meets(box) > 0),
    );
    if (step < 0) continue;
    crowds.slice(step).forEach((crowd) => crowd.add(box));
    standing.set(index, { ...spot, from: steps[step] });
  }
}
