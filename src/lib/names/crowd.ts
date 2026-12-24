import { lastIn, phasesFrom, type Phase } from "./swell.js";
import { areApart, lastMeeting, type Box, type Placed } from "./through.js";

// Names that meet at a zoom or closer are so near at that zoom, at most: twice as far as one reaches from its node
export interface Reach {
  readonly x: number;
  readonly y: number;
}

const acrossOf = ({ x0, x1, w }: Box) => Math.abs(x0) + Math.abs(x1) + w / 2;
const upOf = ({ y0, y1, h }: Box) => Math.abs(y0) + Math.abs(y1) + h / 2;

/** How far the furthest of all names reaches from its node, across and up or down */
export const furthestOf = (
  names: readonly Box[],
  least: Reach = { x: 0, y: 0 },
): Reach =>
  names.reduce(
    ({ x, y }, name) => ({
      x: Math.max(x, acrossOf(name)),
      y: Math.max(y, upOf(name)),
    }),
    least,
  );

// Between names there is some room
const MORE = 10;

const NEXT = [0, -1, 1];
// The cells to so many on either side, the nearest first
const upTo = (count: number): readonly number[] =>
  count <= 1
    ? NEXT
    : Array.from({ length: 2 * count + 1 }, (_, i) =>
        i % 2 === 0 ? i / 2 : -(i + 1) / 2,
      );

/**
 * The names that show at a zoom, in cells as large as two that meet can be apart, going by how far the names were known
 * to reach. One that reaches further is looked for in more of them
 */
export class Crowd<Name extends Placed> {
  readonly #cells = new Map<number, Name[]>();
  readonly #zoom: number;
  readonly #phases: readonly Phase[];
  readonly #wide: number;
  readonly #high: number;
  // How far those reach that are in it
  #across = 0;
  #up = 0;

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
    this.#across = Math.max(this.#across, acrossOf(name));
    this.#up = Math.max(this.#up, upOf(name));
    const at = this.#at(name);
    const there = this.#cells.get(at);
    if (there) there.push(name);
    else this.#cells.set(at, [name]);
  }

  remove(name: Name): void {
    const at = this.#at(name);
    const there = this.#cells.get(at)!;
    this.#cells.set(
      at,
      there.filter((other) => other !== name),
    );
  }

  // Calls `visit` with those that stand near, until it answers that it is enough
  #near(name: Placed, visit: (other: Name) => boolean): void {
    const far = (reach: number, cell: number) =>
      upTo(Math.ceil((reach + MORE) / this.#zoom / cell));
    const rows = far(this.#up + upOf(name), this.#high);
    for (const right of far(this.#across + acrossOf(name), this.#wide))
      for (const down of rows)
        if (this.#cells.get(this.#at(name, right, down))?.some(visit)) return;
  }

  #lastWith(name: Placed, other: Placed): number {
    if (areApart(name, other, this.#zoom)) return 0;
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
