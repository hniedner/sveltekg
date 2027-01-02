// Above the middle of the radial layout: its rows, between the lines that lead from the middle to both sides.
import type { Crown } from "./crown.ts";
import type { Place, Places } from "./place.ts";
import { FIRST } from "./radial-size.js";
import { Spread } from "./ranks/spread.js";

// Between a node and the lines to the columns: below it, and beside it
const [CLEAR, BESIDE] = [16, 24];
// A row that has no room rises in such steps
const RISE = 8;
// A node that stood there gives way less than a new one
const STOOD = 10;

// How high a line from the middle is at so far aside; beyond its end is a column, as high as that
function heightOf(line: readonly Place[], x: number): number {
  const end = line[line.length - 1];
  if (end.x * x < 0) return -Infinity;
  const at = line.findIndex((place) => Math.abs(place.x) >= Math.abs(x));
  if (at < 1) return at < 0 ? end.y : 0;
  const [a, b] = [line[at - 1], line[at]];
  const share = (Math.abs(x) - Math.abs(a.x)) / Math.abs(b.x - a.x);
  return a.y + share * (b.y - a.y);
}

interface Room {
  /** Between two rows, and between two nodes of a row at least */
  readonly rank: number;
  readonly gap: number;
  /** What is at both sides: the highest line from the middle, and the column at its end */
  readonly borders: readonly (readonly Place[])[];
  readonly before: Places | undefined;
  /** To each side the picture is so wide in any case */
  readonly wide: number;
}

interface Row {
  readonly ids: readonly string[];
  readonly y: number;
  /** How far aside it may reach to the left and to the right */
  readonly least: number;
  readonly most: number;
}

// Clear of the lines to one side, which rise outwards, and of the column at their end; `far` at most
function reachOf(
  { borders, gap }: Room,
  side: -1 | 1,
  y: number,
  far: number,
): number {
  const isFree = (reach: number) =>
    borders.every((line) => {
      const x = reach + Math.max(BESIDE, gap);
      const isOver = x > Math.abs(line[line.length - 1].x);
      return heightOf(line, side * x) + (isOver ? gap : CLEAR) <= y;
    });
  if (isFree(far)) return far;
  let [free, not] = [0, far];
  while (not - free > 1) {
    const half = (free + not) / 2;
    if (isFree(half)) free = half;
    else not = half;
  }
  return free;
}

// The nearest row first. One that has no room for its nodes between the lines stands higher, and all over it do too
function rowsIn(crown: Crown, room: Room): Row[] {
  const { rank, gap, wide } = room;
  const rows: string[][] = [];
  crown.forEach(({ row }, id) => (rows[row] ??= []).push(id));
  let y = FIRST - rank;
  return rows.map((ids) => {
    y += rank;
    const needed = (ids.length - 1) * gap;
    const reach = (side: -1 | 1) =>
      reachOf(room, side, y, Math.max(wide, needed / 2));
    while (reach(-1) + reach(1) < needed) y += RISE;
    return { ids, y, least: -reach(-1), most: reach(1) };
  });
}

// As near as may be to where they stood or want to be
function spread(
  { ids, y, least, most }: Row,
  crown: Crown,
  { gap, before }: Room,
): [string, Place][] {
  const wished = ids
    .map((id) => ({ id, x: before?.get(id)?.x ?? crown.get(id)!.x }))
    .sort((a, b) => a.x - b.x);
  const gaps = wished
    .slice(1)
    .map((_, i) => ({ from: i, to: i + 1, room: gap }));
  const last = wished.length - 1;
  const at = new Spread([...wished.keys()], gaps).to(
    wished.map(({ x }, i) =>
      Math.max(least + i * gap, Math.min(most - (last - i) * gap, x)),
    ),
    wished.map(({ id }) => (before?.has(id) ? STOOD : 1)),
  );
  return wished.map(({ id }, i) => [id, { x: at[i], y }]);
}

/** Whether each row has the length between the columns that its names ask for */
export function hasLength(crown: Crown, room: Room): boolean {
  return rowsIn(crown, room).every(({ ids, least, most }) => {
    const xs = ids.map((id) => crown.get(id)!.x);
    return Math.max(...xs) - Math.min(...xs) <= most - least;
  });
}

/** Where they stand above the middle, in rows */
export const crowned = (crown: Crown, room: Room): Map<string, Place> =>
  new Map(rowsIn(crown, room).flatMap((row) => spread(row, crown, room)));
