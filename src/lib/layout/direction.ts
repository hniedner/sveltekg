import type { Place, Places } from "./place.ts";

export type Direction = "up" | "down" | "left" | "right";
/** On a screen, whose y grows downwards */
export const ON_SCREEN: Readonly<Record<Direction, Direction>> = {
  up: "down",
  down: "up",
  left: "left",
  right: "right",
};

// How far a step goes the asked way, and how far aside
const STEPS: Record<Direction, (x: number, y: number) => [number, number]> = {
  up: (x, y) => [y, x],
  down: (x, y) => [-y, x],
  left: (x, y) => [-x, y],
  right: (x, y) => [x, y],
};

interface Step {
  readonly id: string;
  /** More aside than ahead, which counts only where nothing lies more ahead */
  readonly aside: boolean;
  /** Squared, with what is aside weighted: a neighbour in the row goes before a nearer one below it */
  readonly length: number;
}

const better = (step: Step, best: Step | undefined): boolean =>
  !best || (step.aside === best.aside ? step.length < best.length : best.aside);

const isUpright = (direction: Direction) =>
  direction === "up" || direction === "down";

// Nodes on one place lie in no direction: right and down go through them in their order, left and up back
function onSamePlace(
  places: Places,
  from: string,
  direction: Direction,
): string | undefined {
  const { x, y } = places.get(from)!;
  const same = [...places]
    .filter(([, place]) => place.x === x && place.y === y)
    .map(([id]) => id);
  const by = direction === "right" || direction === "down" ? 1 : -1;
  return same[same.indexOf(from) + by];
}

// The step from one place to another; undefined when it does not lead the asked way
function stepTo(
  id: string,
  from: Place,
  to: Place,
  direction: Direction,
): Step | undefined {
  const [ahead, signed] = STEPS[direction](to.x - from.x, to.y - from.y);
  if (ahead <= 0) return undefined;
  const aside = Math.abs(signed);
  return {
    id,
    aside: isUpright(direction) ? aside > ahead : aside >= ahead,
    length: ahead ** 2 + 2 * aside ** 2,
  };
}

/**
 * The node an arrow key leads to: the nearest of those that lie more ahead than aside, or else the nearest that lies
 * ahead at all. A node just between two directions belongs to up or down alone: only when each belongs to one
 * direction are all nodes reached.
 */
export function nextNode(
  places: Places,
  from: string,
  direction: Direction,
): string | undefined {
  const here = places.get(from);
  if (!here) return undefined;
  const best = [...places]
    .flatMap(([id, place]) => stepTo(id, here, place, direction) ?? [])
    .reduce<Step | undefined>(
      (so, step) => (better(step, so) ? step : so),
      undefined,
    );
  return onSamePlace(places, from, direction) ?? best?.id;
}

/** The node nearest to a place; of several the first */
export function nearest(places: Places, to: Place): string | undefined {
  let best: { id: string; away: number } | undefined;
  for (const [id, { x, y }] of places) {
    const away = Math.hypot(x - to.x, y - to.y);
    if (!best || away < best.away) best = { id, away };
  }
  return best?.id;
}
