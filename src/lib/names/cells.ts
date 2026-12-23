// Finds what lies near a place without looking at all there is.
import type { Place } from "../layout/place.ts";
import type { Piece } from "./through.ts";

export interface Box {
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
}

// At most so many cells along a side: a few nodes may stand very far out
const MOST = 200;
// More than any column there is, so a cell is one number
const ROW = 4096;

const spread = ([from, to]: readonly [number, number]) => to - from;

function sideOf(box: Box, count: number): number {
  const [wide, high] = [spread(box.x), spread(box.y)];
  const even = Math.sqrt((wide * high) / Math.max(1, count));
  return Math.max(even, Math.max(wide, high) / MOST) || 1;
}

/** Is told of a thing by its number, and answers whether that is enough */
type Visit = (thing: number) => boolean;

/** Things by their number, in square cells about as many as there are things */
export class Cells {
  readonly #side: number;
  readonly #box: Box;
  readonly #cells = new Map<number, number[]>();
  // By which search a thing was last found: one that is in several cells is found once
  readonly #found: number[] = [];
  #search = 0;

  constructor(box: Box, count: number) {
    this.#box = box;
    this.#side = sideOf(box, count);
  }

  // From where on a search that begins at the first cell goes no lower than 0
  #column(x: number): number {
    return Math.floor((x - this.#box.x[0]) / this.#side) + MOST + 3;
  }
  #row(y: number): number {
    return Math.floor((y - this.#box.y[0]) / this.#side) + MOST + 3;
  }

  #put(column: number, row: number, thing: number): void {
    const key = column * ROW + row;
    const there = this.#cells.get(key);
    if (there) there.push(thing);
    else this.#cells.set(key, [thing]);
  }

  add(x: number, y: number, thing: number): void {
    this.#put(this.#column(x), this.#row(y), thing);
  }

  /** A straight line, in every cell that it passes */
  addLine(line: Piece, thing: number): void {
    const { px, py, qx, qy } = line;
    if (px > qx) this.#addLine({ px: qx, py: qy, qx: px, qy: py }, thing);
    else this.#addLine(line, thing);
  }

  // From left to right
  #addLine({ px, py, qx, qy }: Piece, thing: number): void {
    const [first, last] = [this.#column(px), this.#column(qx)];
    const heightAt = (column: number) => {
      const x = this.#box.x[0] + (column - MOST - 3) * this.#side;
      return py + ((qy - py) * (x - px)) / (qx - px);
    };
    for (let column = first; column <= last; column += 1) {
      const from = this.#row(column === first ? py : heightAt(column));
      const to = this.#row(column === last ? qy : heightAt(column + 1));
      this.#putAll(column, Math.min(from, to), Math.max(from, to), thing);
    }
  }

  #putAll(column: number, from: number, to: number, thing: number): void {
    for (let row = from; row <= to; row += 1) this.#put(column, row, thing);
  }

  #visit(column: number, row: number, visit: Visit): boolean {
    const there = this.#cells.get(column * ROW + row);
    if (!there) return false;
    for (const thing of there) {
      if (this.#found[thing] === this.#search) continue;
      this.#found[thing] = this.#search;
      if (visit(thing)) return true;
    }
    return false;
  }

  /**
   * Visits what is around a place from near to far, but only in a box: as long as `reach` answers with more than the
   * distance so far, or until a visit answers that it is enough
   */
  around(
    { x, y }: Place,
    within: Box,
    reach: () => number,
    visit: Visit,
  ): void {
    this.#search += 1;
    const [column, row] = [this.#column(x), this.#row(y)];
    const [left, right] = within.x.map((at) => this.#column(at));
    const [low, high] = within.y.map((at) => this.#row(at));
    const last = Math.max(column - left, right - column, row - low, high - row);
    for (let ring = 0; ring <= Math.min(last, MOST + 2); ring += 1) {
      if ((ring - 1) * this.#side > reach()) return;
      const columns = [column - ring, column + ring, left, right] as const;
      const rows = [row - ring, row + ring, low, high] as const;
      if (this.#ring(columns, rows, visit)) return;
    }
  }

  // The cells of a ring that are in the box: its outer columns whole, and of those between them the ends
  #ring(columns: Range, rows: Range, visit: Visit): boolean {
    const [from, to, left, right] = columns;
    const [bottom, top, low, high] = rows;
    const isIn = (row: number) => row >= low && row <= high;
    const ends = [...new Set([bottom, top])].filter(isIn);
    for (let i = Math.max(from, left); i <= Math.min(to, right); i += 1) {
      const isWhole = i === from || i === to;
      const all = isWhole
        ? steps(Math.max(bottom, low), Math.min(top, high))
        : ends;
      if (all.some((row) => this.#visit(i, row, visit))) return true;
    }
    return false;
  }
}

/** Of a ring: from and to, and what of it is in the box */
type Range = readonly [number, number, number, number];

const steps = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
