// Above the middle of the radial layout: what it ranks under, row by row, nearest first.
import type { Kin } from "./kin.ts";
import type { Place, Places } from "./place.ts";
import { dice } from "./links.js";
import { Polish } from "./polish.js";
import { FIRST } from "./radial-size.js";
import { Spread } from "./ranks/spread.js";

const ROUNDS = 12;
// So often each is tried elsewhere in its row, in so many places
const [POLISHED, TRIES] = [12, 12];
// The radius of a node there
const SMALL = 6;
// Between a node and its name, and between that and the next node
const ASIDE = 14;
// Between a node and the lines to the columns: below it, and beside it
const [CLEAR, BESIDE] = [16, 24];

/** An edge, upwards, by the ids of its nodes */
export type Lead = readonly [string, string];

interface Member {
  readonly id: string;
  /** Of its name */
  readonly width: number;
  x: number;
  readonly up: Member[];
  readonly down: Member[];
  rank: number;
}

/** By id: how far to the right a node stands, with room for its name, and its row, the nearest being 0 */
export type Crown = ReadonlyMap<
  string,
  { readonly x: number; readonly row: number }
>;

function membersOf(
  above: readonly Kin[],
  leads: readonly Lead[],
  widthOf: (id: string) => number,
): Member[] {
  const members = new Map(
    above.map(({ id }): [string, Member] => [
      id,
      { id, width: widthOf(id), up: [], down: [], rank: 0, x: 0 },
    ]),
  );
  for (const [from, to] of leads) {
    const [a, b] = [members.get(from), members.get(to)];
    if (!a || !b) continue;
    a.up.push(b);
    b.down.push(a);
  }
  return [...members.values()];
}

// The longest way up from the middle, so that all lead upwards; what leads in a circle stays where it was reached
function rank(members: readonly Member[]): void {
  const waiting = new Map(
    members.map((member) => [member, member.down.length]),
  );
  const ready = members.filter(({ down }) => down.length === 0);
  // Grows while it is walked
  for (const member of ready)
    for (const over of member.up) {
      over.rank = Math.max(over.rank, member.rank + 1);
      const left = waiting.get(over)! - 1;
      waiting.set(over, left);
      if (left === 0) ready.push(over);
    }
}

// A node stands about the middle of those it is joined to, the nearest ones also of the middle of all
function wishOf({ up, down, rank }: Member): number {
  const near = [...up, ...down].map(({ x }) => x);
  if (rank === 0) near.push(0);
  return near.reduce((a, b) => a + b, 0) / (near.length || 1);
}

// As near to where they want to be as their names allow
function stand(row: Member[]): void {
  const wishes = new Map(row.map((member) => [member, wishOf(member)]));
  row.sort((a, b) => wishes.get(a)! - wishes.get(b)!);
  const gaps = row.slice(1).map((_, i) => {
    return { from: i, to: i + 1, room: 2 * ASIDE + row[i].width };
  });
  const at = new Spread([...row.keys()], gaps).to(
    row.map((member) => wishes.get(member)!),
    row.map(() => 1),
  );
  row.forEach((member, i) => {
    member.x = at[i];
  });
}

export function crownOf(
  above: readonly Kin[],
  leads: readonly Lead[],
  widthOf: (id: string) => number,
): Crown {
  const members = membersOf(above, leads, widthOf);
  rank(members);
  const ranks = [...new Set(members.map((member) => member.rank))];
  const rows = ranks
    .sort((a, b) => a - b)
    .map((each) => members.filter((member) => member.rank === each));
  for (let round = 0; round < ROUNDS; round += 1)
    for (const row of round % 2 === 0 ? rows : [...rows].reverse()) stand(row);
  return new Map(
    rows.flatMap((row, i) => row.map(({ id, x }) => [id, { x, row: i }])),
  );
}

/** Down to the middle, as in folded ranks */
export interface Descent {
  /** From the top, each with its steps to the right */
  readonly rows: readonly { readonly id: string; readonly step: number }[];
  /** By id, what each stands under, the middle too */
  readonly parents: ReadonlyMap<string, string>;
}

type Overs = (id: string) => readonly string[];

/** The middle and all it leads to */
function ledFrom(
  middle: readonly string[],
  above: readonly Kin[],
  overs: Overs,
): Set<string> {
  const led = new Set(middle);
  for (const { id, parent } of above)
    if (led.has(parent!.id) && overs(parent!.id).includes(id)) led.add(id);
  return led;
}

// Each hangs under the nearest that it leads to, and what the middle does not lead to where it was reached
function overOf(
  above: readonly Kin[],
  middle: readonly string[],
  leads: readonly Lead[],
  crown: Crown,
): Map<string, string> {
  const rowOf = (id: string) => crown.get(id)?.row ?? -1;
  // The nearest first
  const overs: Overs = (id) =>
    leads
      .filter(([from, to]) => from === id && rowOf(to) > rowOf(id))
      .map(([, to]) => to)
      .sort((a, b) => rowOf(a) - rowOf(b));
  const over = new Map(above.map(({ id, parent }) => [id, parent!.id]));
  for (const id of ledFrom(middle, above, overs)) {
    const [nearest] = overs(id);
    if (nearest) over.set(id, nearest);
    else over.delete(id);
  }
  return over;
}

/** What leads to the middle comes last. A single chain has no steps */
export function descentTo(
  middle: readonly string[],
  above: readonly Kin[],
  leads: readonly Lead[],
  crown: Crown,
): Descent {
  const parents = overOf(above, middle, leads, crown);
  const way = new Set<string | undefined>();
  for (let id: string | undefined = middle[0]; id; id = parents.get(id))
    way.add(id);
  const under = (parent: string | undefined) =>
    [...crown.keys(), ...middle]
      .filter((id) => parents.get(id) === parent)
      .sort((a, b) => Number(way.has(a)) - Number(way.has(b)));
  const isChain = above.every(({ id }) => way.has(id));
  const rowsUnder = (id: string | undefined, step: number): Descent["rows"] =>
    under(id)
      .filter((each) => crown.has(each))
      .flatMap((each) => [
        { id: each, step: isChain ? 0 : step },
        ...rowsUnder(each, step + 1),
      ]);
  return { rows: rowsUnder(undefined, 0), parents };
}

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
  /** Between two rows */
  readonly rank: number;
  /** What is at both sides: the highest line from the middle, and the column at its end */
  readonly borders: readonly (readonly Place[])[];
  readonly before: Places | undefined;
  /** The middle */
  readonly middle: Places;
  readonly leads: readonly Lead[];
  /** How wide names are in full, by the id of their node */
  readonly full: (id: string) => number;
}

/**
 * Where they stand above the middle, and above the lines that lead from there to both sides: where they stood, if that is
 * still so, else in their rows, as far in as they must and there where lines pass few nodes and names
 */
export function crowned(
  crown: Crown,
  { rank, borders, before, middle, leads, full }: Room,
): Map<string, Place> {
  const floor = (x: number) =>
    Math.max(
      0.7 * FIRST,
      ...borders.map((line) => {
        const beyond = x + Math.sign(x) * BESIDE;
        return heightOf(line, beyond) + CLEAR;
      }),
    );
  const inRow = ({ x: wide, row }: { x: number; row: number }): Place => {
    const y = FIRST + rank * row;
    let x = wide;
    while (Math.abs(x) > 1 && floor(x) > y) x *= 0.9;
    return { x, y };
  };
  const stays = (stood: Place | undefined) =>
    stood && stood.y > floor(stood.x) - CLEAR ? stood : undefined;
  const ids = [...crown.keys(), ...middle.keys()];
  const at = ids.map(
    (id) => middle.get(id) ?? stays(before?.get(id)) ?? inRow(crown.get(id)!),
  );
  const index = new Map(ids.map((id, i) => [id, i]));
  const polish = new Polish(
    {
      ...{ at, radius: SMALL },
      names: ids.map((id) => (crown.has(id) ? full(id) : 0)),
      edges: leads.flatMap(([from, to]) => {
        const [a, b] = [index.get(from), index.get(to)];
        return a === undefined || b === undefined ? [] : [[a, b] as const];
      }),
      isAllowed: ({ x, y }) => y > floor(x),
    },
    dice(1),
  );
  const fresh = [...crown.keys()].filter((id) => !stays(before?.get(id)));
  for (let round = 0; round < POLISHED; round += 1)
    for (const id of fresh) polish.improve(index.get(id)!, round, TRIES);
  return new Map([...crown.keys()].map((id, i) => [id, at[i]]));
}
