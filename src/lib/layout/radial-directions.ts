// In which direction from the middle each node of the rings stands: near the wished one, in the order of its ring, with the
// room that it needs, and near the one it hangs on. Lines from ring to ring in one order that go round no other node cannot
// cross. (d3-hierarchy packs branches by their outlines at any width, Graphviz' twopi shares the circle out by leaves: neither
// says how large the rings have to be.)
import { needsOf, TURN, type Needs, type Rings } from "./radial-needs.js";

// A round of all rings carries a push from the middle to the rim and back: a few do, but where there is no room
const MOST_ROUNDS = 8;

/** The least directions from the wished ones on, one `way` round, that keep all distances; undefined where none do */
function pushed(
  { starts, parents }: Rings,
  { rooms, reaches }: Needs,
  wishes: readonly number[],
  way: 1 | -1,
): Float64Array | undefined {
  // Along the way
  const at = Float64Array.from(wishes, (wish) => way * wish);
  const count = starts.length - 1;
  let isMoved = true;
  const push = (node: number, from: number, by: number) => {
    const to = at[from] + by;
    if (to <= at[node] + 1e-9) return;
    at[node] = to;
    isMoved = true;
  };
  const next = (node: number, from: number, turn: number) =>
    push(node, from, Math.max(rooms[from], rooms[node]) - turn);
  const alongRing = (ring: number) => {
    const [start, end] = [starts[ring], starts[ring + 1] - 1];
    if (end <= start) return;
    const [first, last] = way === 1 ? [start, end] : [end, start];
    for (let node = first; node !== last; node += way)
      next(node + way, node, 0);
    next(first, last, TURN);
  };
  // Between the nodes of a ring and those they hang on
  const alongLines = (ring: number, isOutwards: boolean) => {
    for (let node = starts[ring]; node < starts[ring + 1]; node += 1) {
      const parent = parents[node];
      if (parent < 0) continue;
      const [to, from] = isOutwards ? [node, parent] : [parent, node];
      push(to, from, -reaches[parent]);
    }
  };
  for (let round = 0; isMoved; round += 1) {
    if (round === MOST_ROUNDS) return undefined;
    isMoved = false;
    alongRing(0);
    for (let ring = 1; ring < count; ring += 1) {
      alongLines(ring, true);
      alongRing(ring);
    }
    for (let ring = count - 1; ring > 0; ring -= 1) {
      alongLines(ring, false);
      alongRing(ring - 1);
    }
  }
  return at.map((angle) => way * angle);
}

/** Undefined where the rings are too small. Midway between all pushed one way and all pushed the other */
export function directionsOf(
  rings: Rings,
  radii: readonly number[],
  wishes: readonly number[],
): Float64Array | undefined {
  const needs = needsOf(rings, radii);
  const one = pushed(rings, needs, wishes, 1);
  const other = one && pushed(rings, needs, wishes, -1);
  return other && one.map((at, node) => (at + other[node]) / 2);
}
