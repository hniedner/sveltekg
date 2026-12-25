// What a search for the room of a name should answer, told by looking at every node and every head of an arrow.
import { GAP, type Spot } from "../src/lib/names/spots.ts";
import { lastOver } from "../src/lib/names/through.ts";
import type { Look, Mark } from "../src/lib/names/under.ts";

export const GROWN = { from: 0, to: Infinity, at: 1, by: 0 };
/** How far the ground of a name reaches beside it */
export const BESIDE = 6;

interface Drawn {
  readonly nodes: readonly { x: number; y: number; size: number }[];
  readonly marks: readonly Mark[];
}

// The closest zoom at which a node or a head is under a place, by looking at each
function discUnder(
  { nodes, marks }: Drawn,
  at: number,
  box: Spot,
  { heads, near, beyond }: Look,
  /** Of its radius and the room around it */
  part = 1,
) {
  const own = nodes.map(({ x, y, size }) => ({
    ...{ x, y, ox: 0, oy: 0 },
    ...{ r: size + (heads && !near ? beyond : 0), free: GAP },
  }));
  const all = [...own, ...(heads ? marks : [])];
  const seen = near ? { ...box, w: box.w + 2 * BESIDE } : box;
  return all.reduce((most, disc, i) => {
    if (i === at) return most;
    const free = heads && !near ? disc.free : 0;
    const zoom = lastOver(
      { ...disc, r: part * disc.r, free: part * free },
      nodes[at].x,
      nodes[at].y,
      seen,
      GROWN,
    );
    return Math.max(most, zoom);
  }, 0);
}

/**
 * The places of which what was said is not so: free of all beyond the floor where something is surely under it, or
 * taken at a zoom at which nothing is. A disc is taken for a square here: the round one in it is surely under, its
 * corners need not be
 */
export const wrongPlaces = (
  all: Drawn,
  at: number,
  spots: readonly Spot[],
  floor: number,
  look: Look,
  said: readonly number[],
): readonly Spot[] =>
  spots.filter((box, i) => {
    const most = discUnder(all, at, box, look);
    const surely = discUnder(all, at, box, look, Math.SQRT1_2);
    if (said[i] === floor) return surely > floor;
    return !(said[i] > floor && said[i] <= most);
  });
