// Finds what lies near a place without looking at all there is.
import { usualDistance } from "../layout/place-new.js";
import { boxOf, type Place } from "../layout/place.js";
import type { Piece } from "./through.ts";

export interface Box {
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
}

// A search looks at no more than so many cells along a side, where nodes lie evenly and where they do not
const [EVEN, UNEVEN] = [200, 32];
// Evenly: where cells that hold one node on the average hold no more than so many
const FULL = 500;
// From one size of the cells to the next
const LARGER = 4;
// A cell is one number
const ROW = 1_000_003;
// Lines that would lie in more cells are looked at in every search: cells are so large that there are few of them
const MOST = 400;

const spread = ([from, to]: readonly [number, number]) => to - from;

// Of so many of them, one that few are more than
const USUAL = 0.95;

// How far places are usually from the next one; of those that are not on one place, where that is most of them
const spacingOf = (places: readonly Place[]): number =>
  usualDistance(places) || usualDistance(places, USUAL) || 1;

/** How things are put into cells */
export interface Sizing {
  /** Where the first cell begins: far from 0 the numbers would lose what is between the nodes */
  readonly origin: Place;
  /** The side of the smallest cells */
  readonly least: number;
  /** They lie evenly, and cells of one size will do. Else a search that goes further has larger ones */
  readonly isEven: boolean;
}

const lengthOf = ({ px, py, qx, qy }: Piece) =>
  Math.abs(qx - px) + Math.abs(qy - py);

/** Is told of a thing by its number, and answers whether that is enough */
type Visit = (thing: number) => boolean;

/** Things by their number, in square cells of this side */
class Cells {
  readonly #side: number;
  readonly #origin: Place;
  readonly #cells = new Map<number, number[]>();
  readonly #long: number[] = [];
  // By which search a thing was last found: one that is in several cells is found once
  readonly #found: number[] = [];
  #search = 0;

  constructor(side: number, origin: Place) {
    this.#side = side;
    this.#origin = origin;
  }

  #across(x: number): number {
    return Math.floor((x - this.#origin.x) / this.#side);
  }

  #up(y: number): number {
    return Math.floor((y - this.#origin.y) / this.#side);
  }

  // Two cells that share a number, as very far from each other, cost a look and no more
  #put(column: number, row: number, thing: number): void {
    const key = column * ROW + row;
    const there = this.#cells.get(key);
    if (there) there.push(thing);
    else this.#cells.set(key, [thing]);
  }

  get fullest(): number {
    return Math.max(0, ...[...this.#cells.values()].map((all) => all.length));
  }

  add({ x, y }: Place, thing: number): void {
    this.#put(this.#across(x), this.#up(y), thing);
  }

  /** A straight line, in every cell that it passes */
  addLine(line: Piece, thing: number): void {
    const { px, py, qx, qy } = line;
    if (lengthOf(line) > MOST * this.#side) this.#long.push(thing);
    else if (px > qx) this.#addLine({ px: qx, py: qy, qx: px, qy: py }, thing);
    else this.#addLine(line, thing);
  }

  // From left to right
  #addLine({ px, py, qx, qy }: Piece, thing: number): void {
    const [first, last] = [this.#across(px), this.#across(qx)];
    const heightAt = (column: number) => {
      const x = this.#origin.x + column * this.#side;
      return py + ((qy - py) * (x - px)) / (qx - px);
    };
    for (let column = first; column <= last; column += 1) {
      const from = this.#up(column === first ? py : heightAt(column));
      const to = this.#up(column === last ? qy : heightAt(column + 1));
      this.#putAll(column, Math.min(from, to), Math.max(from, to), thing);
    }
  }

  #putAll(column: number, from: number, to: number, thing: number): void {
    for (let row = from; row <= to; row += 1) this.#put(column, row, thing);
  }

  #visit(column: number, row: number, visit: Visit): boolean {
    const there = this.#cells.get(column * ROW + row);
    return there !== undefined && this.#among(there, visit);
  }

  #among(there: readonly number[], visit: Visit): boolean {
    for (const thing of there) {
      if (this.#found[thing] === this.#search) continue;
      this.#found[thing] = this.#search;
      if (visit(thing)) return true;
    }
    return false;
  }

  around({ x, y }: Place, within: Box, reach: () => number, visit: Visit) {
    this.#search += 1;
    if (this.#among(this.#long, visit)) return;
    const [column, row] = [this.#across(x), this.#up(y)];
    const [left, right] = within.x.map((at) => this.#across(at));
    const [low, high] = within.y.map((at) => this.#up(at));
    const last = Math.max(column - left, right - column, row - low, high - row);
    for (let ring = 0; ring <= last; ring += 1) {
      if ((ring - 1) * this.#side > reach()) return;
      const columns = [column - ring, column + ring, left, right] as const;
      const rows = [row - ring, row + ring, low, high] as const;
      if (this.#ring(columns, rows, visit)) return;
    }
  }

  // The cells of a ring that are in the box: its outer columns whole, and of those between them the ends. Plain loops, as
  // most of the time goes into them
  #ring(columns: Range, rows: Range, visit: Visit): boolean {
    const [from, to, left, right] = columns;
    const [bottom, top] = rows;
    for (let i = Math.max(from, left); i <= Math.min(to, right); i += 1) {
      const step = i === from || i === to ? 1 : top - bottom;
      if (this.#column(i, rows, step, visit)) return true;
    }
    return false;
  }

  #column(
    column: number,
    [bottom, top, low, high]: Range,
    step: number,
    visit: Visit,
  ): boolean {
    for (let row = bottom; row <= top; row += step)
      if (row >= low && row <= high && this.#visit(column, row, visit))
        return true;
    return false;
  }
}

/** Of a ring: from and to, and what of it is in the box */
type Range = readonly [number, number, number, number];

// How many places the fullest cell has
function fullestOf(
  places: readonly Place[],
  side: number,
  origin: Place,
): number {
  const cells = new Cells(side, origin);
  places.forEach((place, i) => cells.add(place, i));
  return cells.fullest;
}

/** For nodes at these places. One that lies far out, or many on one place, must not have all others in one cell */
export function sizingOf(places: readonly Place[]): Sizing {
  const { x, y } = boxOf(places);
  const [wide, high] = [spread(x), spread(y)];
  const each = Math.sqrt((wide * high) / places.length);
  const even = Math.max(each, Math.max(wide, high) / EVEN) || 1;
  const origin = { x: x[0], y: y[0] };
  return fullestOf(places, even, origin) <= FULL
    ? { origin, least: even, isEven: true }
    : { origin, least: spacingOf(places), isEven: false };
}

/**
 * Things in cells of several sizes, each made when a search first needs it: so that one that goes far looks at few empty
 * cells, and a near one at few things
 */
class Sizes {
  readonly #sizing: Sizing;
  readonly #made = new Map<number, Cells>();
  readonly #fill: (cells: Cells) => void;

  constructor(sizing: Sizing, fill: (cells: Cells) => void) {
    this.#sizing = sizing;
    this.#fill = fill;
  }

  #sideFor(long: number): number {
    const across = this.#sizing.isEven ? EVEN : UNEVEN;
    let side = this.#sizing.least;
    while (side * across < long && side < Infinity) side *= LARGER;
    return side;
  }

  #for(long: number): Cells {
    const side = this.#sideFor(long);
    const made = this.#made.get(side) ?? new Cells(side, this.#sizing.origin);
    if (!this.#made.has(side)) this.#fill(made);
    this.#made.set(side, made);
    return made;
  }

  /**
   * Visits what is around a place: the long lines first, wherever they are, then the rest from near to far, but only in a
   * box: as long as `reach` answers with more than the distance so far, or until a visit answers that it is enough
   */
  around(place: Place, within: Box, reach: () => number, visit: Visit): void {
    const long = Math.max(spread(within.x), spread(within.y));
    this.#for(long).around(place, within, reach, visit);
  }
}

/** Places, or those of them with these numbers */
export const placesIn = (
  places: readonly Place[],
  sizing: Sizing,
  found: Iterable<number> = places.keys(),
): Sizes => {
  const all = [...found];
  return new Sizes(sizing, (cells) => {
    for (const i of all) cells.add(places[i], i);
  });
};

/** Straight lines */
export function linesIn(lines: readonly Piece[], sizing: Sizing): Sizes {
  const long = lines.map(lengthOf).sort((a, b) => a - b);
  const usual = long[Math.floor(USUAL * long.length)] ?? 0;
  const least = Math.max(sizing.least, usual / MOST);
  return new Sizes({ ...sizing, least }, (cells) =>
    lines.forEach((at, i) => cells.addLine(at, i)),
  );
}

export type { Sizes };
