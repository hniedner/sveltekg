import type { Place } from "../layout/place.ts";
import type { Box } from "./cells.ts";
import type { Spot } from "./spots.ts";
import { lastIn, phasesFrom, shareIn, type Phase } from "./swell.js";
import {
  boundsIn,
  lastOver,
  lastThrough,
  leavesThrough,
  reachOf,
  type Disc,
  type Piece,
} from "./through.js";

// The ends of a name along one axis, where its node is a dot and where it has its size. A little more than it takes
const endsOf = (at: number, more: number, long: number): number[] => {
  const half = long / 2 + 2;
  return [at - half, at + half, at + more - half, at + more + half];
};

/** Where something may be under one of these places of a name at a zoom. It reaches `more` pixels from its place */
export function around(
  { x, y }: Place,
  spots: readonly Spot[],
  zoom: number,
  more: number,
): Box {
  const side = (at: number, ends: (spot: Spot) => number[]) => {
    const all = spots.flatMap(ends);
    const [least, most] = [Math.min(0, ...all), Math.max(0, ...all)];
    return [at + (least - more) / zoom, at + (most + more) / zoom] as const;
  };
  return {
    x: side(x, ({ x0, x1, w }) => endsOf(x0, x1, w)),
    y: side(y, ({ y0, y1, h }) => endsOf(y0, y1, h)),
  };
}

/** Tells of a piece of a line, from the node, whether it is under a place of its name at a zoom or closer */
export function strikes(
  spot: Spot,
  zoom: number,
  all: readonly Phase[],
): (piece: Piece) => boolean {
  const phases = phasesFrom(all, zoom);
  const bounds = phases.map((phase) => boundsIn(spot, phase));
  const share = shareIn(phases, zoom);
  return (piece) => {
    const { px, py, qx, qy } = piece;
    // One from the node itself leaves the name only as the node grows
    if (px === 0 && py === 0)
      return (
        leavesThrough(qx, qy, spot, share) || leavesThrough(qx, qy, spot, 1)
      );
    let at = 0;
    return lastIn(phases, zoom, () => lastThrough(piece, bounds[at++])) > zoom;
  };
}

/** Finds for the places of one name a zoom at which something is under them, closer than `floor` */
export class Search {
  /** By place; `floor` as long as nothing is */
  readonly last: number[];
  readonly #spots: readonly Spot[];
  readonly #fars: readonly number[];
  readonly #phases: readonly Phase[];
  // The zoom that something must be under a place at to say more of it, and the least of all
  readonly #than: number[];
  #least: number;
  readonly #far: number;

  constructor(spots: readonly Spot[], floor: number, phases: readonly Phase[]) {
    this.#spots = spots;
    this.#phases = phasesFrom(phases, floor);
    this.#fars = spots.map(reachOf);
    this.#far = Math.max(0, ...this.#fars);
    this.last = spots.map(() => floor);
    this.#than = [...this.last];
    this.#least = floor;
  }

  /** Nothing can be said of any place any more */
  get isDone(): boolean {
    return this.#least === Infinity;
  }

  /** How far away something may be that says more, in units. It reaches `more` pixels from its place */
  reach(more: number): number {
    return (this.#far + more) / this.#least;
  }

  #found(index: number, zoom: number): void {
    if (zoom <= this.#than[index]) return;
    this.last[index] = zoom;
    this.#than[index] = Infinity;
    this.#least = Math.min(...this.#than);
  }

  /** Something at a place of the graph. `more`: how far such things reach at most */
  disc(disc: Disc, { x, y }: Place, more: number): void {
    const near = Math.hypot(disc.x - x, disc.y - y);
    for (let i = 0; i < this.#spots.length; i += 1) {
      if (this.#than[i] * near >= this.#fars[i] + more) continue;
      const zoom = lastIn(this.#phases, this.#than[i], (phase) =>
        lastOver(disc, x, y, this.#spots[i], phase),
      );
      this.#found(i, zoom);
    }
  }
}
