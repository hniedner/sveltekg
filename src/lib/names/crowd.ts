import { lastIn, phasesFrom, type Phase } from "./swell.js";
import { lastMeeting, type Box, type Placed } from "./through.js";

// Names that meet at a zoom or closer are so near at that zoom, at most: twice as far as one reaches from its node
export interface Reach {
  readonly x: number;
  readonly y: number;
}

/** How far the furthest of all names reaches from its node, across and up or down */
export const furthestOf = (
  names: readonly Box[],
  least: Reach = { x: 0, y: 0 },
): Reach =>
  names.reduce(
    ({ x, y }, { x0, y0, x1, y1, w, h }) => ({
      x: Math.max(x, Math.abs(x0) + Math.abs(x1) + w / 2),
      y: Math.max(y, Math.abs(y0) + Math.abs(y1) + h / 2),
    }),
    least,
  );

// Between names there is some room
const MORE = 10;

/** The names that show at a zoom, in cells as large as two that meet can be apart */
export class Crowd<Name extends Placed> {
  readonly #cells = new Map<number, Name[]>();
  readonly #zoom: number;
  readonly #phases: readonly Phase[];
  readonly #wide: number;
  readonly #high: number;

  constructor(zoom: number, { x, y }: Reach, phases: readonly Phase[]) {
    this.#zoom = zoom;
    this.#phases = phasesFrom(phases, zoom);
    this.#wide = (2 * x + MORE) / zoom;
    this.#high = (2 * y + MORE) / zoom;
  }

  // Two cells that share a number, as very far from each other, cost a comparison and no more
  #at({ x, y }: Placed, right = 0, down = 0): number {
    const column = Math.floor(x / this.#wide) + right;
    return column * 1_000_003 + Math.floor(y / this.#high) + down;
  }

  add(name: Name): void {
    const at = this.#at(name);
    const there = this.#cells.get(at);
    if (there) there.push(name);
    else this.#cells.set(at, [name]);
  }

  remove(name: Name): void {
    const at = this.#at(name);
    const there = this.#cells.get(at) ?? [];
    this.#cells.set(
      at,
      there.filter((other) => other !== name),
    );
  }

  // Calls `visit` with those that stand near, until it answers that it is enough
  #near(name: Placed, visit: (other: Name) => boolean): void {
    for (const right of AROUND)
      for (const down of AROUND)
        if (this.#cells.get(this.#at(name, right, down))?.some(visit)) return;
  }

  #lastWith(name: Placed, other: Placed): number {
    return lastIn(this.#phases, this.#zoom, (phase) =>
      lastMeeting(name, other, phase),
    );
  }

  /** Until which zoom one of them meets this one; 0 if none does, here or closer */
  meets(name: Placed): number {
    let last = 0;
    this.#near(name, (other) => {
      last = this.#lastWith(name, other);
      return last > this.#zoom;
    });
    return last > this.#zoom ? last : 0;
  }

  /** All that do */
  meeting(name: Placed): Name[] {
    const all: Name[] = [];
    this.#near(name, (other) => {
      if (this.#lastWith(name, other) > this.#zoom) all.push(other);
      return false;
    });
    return all;
  }
}

const AROUND = [0, -1, 1] as const;
