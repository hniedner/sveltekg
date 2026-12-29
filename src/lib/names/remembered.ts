// Where names stood in the sizes that the view has had. A view that gets smaller moves some names and leaves others out: one
// that is then as large as before has them where they stood when it was so.
import type { Sides } from "./choice.ts";
import type { Kept } from "./graph.ts";

type Places = ReadonlyMap<string, Kept>;

interface Remembered extends Sides {
  readonly placed: Places;
}

/** The latest last */
export type Memory = readonly Remembered[];

const NONE: Places = new Map();
// So many sizes, each with a place for every name
const MOST = 12;
// A view that is larger by this has its names chosen without regard to those of a smaller one, which had less room
const LARGER = Math.log(1.25);

// How far the one is from the other. What a smaller view leaves out is missing in a larger one, so that way counts double
function away(from: Sides, to: Sides): number {
  const sides = [to.width / from.width, to.height / from.height];
  return sides.reduce((sum, by) => {
    const far = Math.log(by);
    return sum + (far > 0 ? 2 * far : -far);
  }, 0);
}

const isLarger = (from: Sides, to: Sides) =>
  Math.log(to.width / from.width) > LARGER ||
  Math.log(to.height / from.height) > LARGER;

// The latest of those that are alike
const nearestTo = (memory: Memory, size: Sides) =>
  memory.reduce<Remembered | undefined>(
    (best, one) => (best && away(best, size) < away(one, size) ? best : one),
    undefined,
  );

/** Where the names of a view of this size are to stay if they can */
export function placesFor(memory: Memory, size: Sides): Places {
  const best = nearestTo(memory, size);
  return best && !isLarger(best, size) ? best.placed : NONE;
}

const areaOf = ({ width, height }: Sides) => width * height;

// Without the one that a larger one is most like: the size to come back to is mostly the larger one. The latest stays
function fewer(memory: Memory): Memory {
  const spare = (one: Remembered) =>
    Math.min(
      ...memory
        .filter((it) => it !== one && areaOf(it) >= areaOf(one))
        .map((it) => away(it, one)),
    );
  const least = memory
    .slice(0, -1)
    .reduce((a, b) => (spare(b) < spare(a) ? b : a));
  return memory.filter((one) => one !== least);
}

export const isSame = (a: Sides, b: Sides) =>
  a.width === b.width && a.height === b.height;

/**
 * With where they stand by now in a view of this size. `isFitted`: the graph has been fitted into it. While a size is on its
 * way the graph is still seen as it was fitted into another one, and what is known of this size is worth more
 */
export function remember(
  memory: Memory,
  size: Sides,
  placed: Places,
  isFitted: boolean,
): Memory {
  const others = memory.filter((one) => !isSame(one, size));
  if (!isFitted && others.length < memory.length) return memory;
  const { width, height } = size;
  const all = [...others, { width, height, placed }];
  return all.length > MOST ? fewer(all) : all;
}
