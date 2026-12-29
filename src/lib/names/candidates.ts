// The places that a name may take, the best first, each with the zoom from which nothing is in its way there.
import type { NameRoom } from "../layout/drawn.ts";
import type { Place } from "../layout/place.ts";
import {
  blockIn,
  foldsOf,
  blocksOf,
  isCut,
  spotAt,
  spotsOf,
  wholeOf,
  type Side,
  type Spot,
  type Text,
} from "./spots.js";
import type { Name } from "./named.ts";
import type { Look, Under } from "./under.ts";

// The sides of a node where a name may stand, the best first
const SIDES: readonly Side[] = [
  "right",
  "left",
  "below",
  "above",
  "right down",
  "right up",
  "left down",
  "left up",
];

export interface Named {
  readonly label: string;
  /** The radius of the node at its full size, in pixels */
  readonly size: number;
  /** How far the heads of arrows reach from the node, in pixels; 0 without one */
  readonly heads: number;
  /** It is to be named in any case, over lines and arrows if need be, but never over a node */
  readonly marked: boolean;
  /** Others stand under it in the picture, and are read by its name */
  readonly leads: boolean;
  /** So many stand under it that they are read as a family, by its name */
  readonly family?: boolean | undefined;
  /** Where the layout has left room for it */
  readonly room?: NameRoom | undefined;
}

/** A place that a name may take */
export interface Candidate {
  readonly spot: Spot;
  /** What may be under it */
  readonly look: Look;
  /** The layout has left room for it there */
  readonly promised: boolean;
  /** From which zoom nothing but another name is in the way, and until which something is: as far as is known */
  free: number;
  taken: number;
  /** What it was cut to, where this is all of it */
  readonly cutTo?: readonly string[];
  /** How many lines it was found to cut */
  cut: number;
}

/** A name that has no place yet, by its number */
export interface Waiting {
  readonly index: number;
  readonly name: Name;
  readonly candidates: readonly Candidate[];
}

// No name is on more: it would be read as a text, or as several names
const LINES = [1, 2, 3];
// But one that has no room for that, not even in the closest views, is read there rather than cut
const MORE_LINES = [4, 5, 6];
const CLEAR: Look = { heads: true, beyond: 0, most: 0 };
const IN_ROOM: Look = { ...CLEAR, near: true };
// A name over more lines cuts a whole fan of them
const FEW = 2;
// Of a node with lines on all sides
const SOME = 6;
// A pill covers so many lines of others at most, at any zoom
export const PILL = 8;
// Of all lines, its node's own among them, a name cuts so many at most that would otherwise be left out
const FEW_IN_ALL = 3;
const ON_PILL: Look = { heads: true, beyond: 0, most: PILL, others: true };
const OVER_LINES: Look = { heads: true, beyond: 0, most: FEW };
const ON_GROUND: Look = { heads: true, beyond: 0, most: FEW_IN_ALL };
/** The same, and no more in close views either */
export const NEAR_GROUND: Look = { ...ON_GROUND };
const OVER_HEADS: Look = { heads: false, beyond: 0, most: Infinity };

// Where lines run beside a node, a name over or under it may be free of them somewhat to a side
const SLID: Partial<Record<Side, readonly Side[]>> = {
  above: ["above right", "above left"],
  below: ["below right", "below left"],
};

const isStraight = (side: Side) => !side.includes(" ");

// A node with lines on all sides has its name on a ground over them, past the heads of the arrows
const beyond = ({ label, size, heads }: Named, text: Text): Spot[] => {
  const blocks = blocksOf(label, text).reverse();
  return SIDES.filter(isStraight).flatMap((side) =>
    blocks.map((block) => spotAt(side, block, size, heads)),
  );
};

/** The same to be looked at under each of these places of a name */
const at = (spots: readonly Spot[], look: Look): Candidate[] =>
  spots.map((spot) => ({
    ...{ spot, look, promised: false },
    ...{ free: Infinity, taken: 0, cut: 0 },
  }));

const inRoom = (
  name: Named,
  room: NameRoom | undefined,
  text: Text,
): Candidate[] => {
  if (!room) return [];
  const block = blockIn(name.label, room, text);
  const [there] = at([spotAt(room.side, block, name.size)], IN_ROOM);
  const one = { ...there, promised: true };
  // One that is named in any case stands there over the heads of arrows, if need be
  return room.only && name.marked ? [one, { ...one, look: OVER_HEADS }] : [one];
};

/**
 * Whether a name may cover any number of lines, of others too. That of a family says what a whole fan is: with lines on
 * all sides it would have none, and a line that is hidden for a part can still be followed
 */
export const coversAny = ({ marked, family }: Named): boolean =>
  marked || family === true;

const pastHeads = (name: Named, text: Text): Candidate[] => {
  const { heads } = name;
  const most = coversAny(name) ? Infinity : SOME;
  return at(beyond(name, text), { heads: true, beyond: heads, most });
};

// The last to be tried: past the heads of arrows, and for one that is named in any case over them
const ifNeedBe = (name: Named, spots: readonly Spot[], text: Text) => {
  if (name.marked) return [...pastHeads(name, text), ...at(spots, OVER_HEADS)];
  return name.room ? [] : pastHeads(name, text);
};

// Where the layout has left room but that is taken: clear of all, but for one that leads others, which cuts few lines
// rather than that they are read without it
function besideRoom(
  { label, size, leads }: Named,
  side: Side,
  free: readonly Spot[],
  text: Text,
): Candidate[] {
  const slid = spotsOf(blocksOf(label, text), size, SLID[side] ?? []);
  const clear = at(slid, IN_ROOM);
  if (!leads) return [...clear, ...at(free, CLEAR)];
  const few = at(slid, { ...IN_ROOM, most: FEW });
  return [...clear, ...at(free, OVER_LINES), ...few];
}

function anywhere(
  name: Named,
  index: number,
  under: Under,
  text: Text,
): Candidate[] {
  const blocks = blocksOf(name.label, text);
  const spots = spotsOf(blocks, name.size, SIDES);
  const free = spots.filter((spot) => !under.isStuck(index, spot));
  const { room } = name;
  return [
    ...(room ? besideRoom(name, room.side, free, text) : at(free, OVER_LINES)),
    ...ifNeedBe(name, spots, text),
  ];
}

// Of one that is named in any case, where all names stand in one column: over the rows that are nearer to it than the name
// is high
const raised = ({ label, size, marked }: Named, text: Text): Candidate[] =>
  marked ? at(spotsOf(blocksOf(label, text), size, ["right up"]), IN_ROOM) : [];

/**
 * The places of the name with this number, the best first. Where the layout has left room it is that, and for one of the
 * first names (`isFirst`) every other, unless the layout says no
 */
export function candidatesOf(
  name: Named,
  index: number,
  under: Under,
  text: Text,
  isFirst: boolean,
): Candidate[] {
  const { room } = name;
  const there = inRoom(name, room, text);
  if (room?.only) return [...there, ...raised(name, text)];
  if (room && !isFirst) return there;
  return [...there, ...anywhere(name, index, under, text)];
}

/** Where a name may cover lines of others on a pill: at its node, or past the heads of the arrows there */
export function pillsOf(
  name: Named,
  index: number,
  under: Under,
  text: Text,
): Candidate[] {
  const { label, room, size, heads } = name;
  if (room?.only)
    return at([spotAt(room.side, blockIn(label, room, text), size)], {
      ...{ ...ON_PILL, near: true },
    });
  const spots = spotsOf(blocksOf(label, text), size, SIDES);
  return [
    ...at(
      spots.filter((spot) => !under.isStuck(index, spot)),
      ON_PILL,
    ),
    ...at(beyond(name, text), { ...ON_PILL, beyond: heads }),
  ];
}

/**
 * Where a name that has found no free ground may stand over lines, also those of its own node, which are as many as it
 * cuts. None where all names stand in one column: there it would be read as that of another row
 */
export const groundsOf = (
  { label, room, size }: Named,
  text: Text,
  look = ON_GROUND,
): Candidate[] =>
  room?.only ? [] : at(spotsOf(blocksOf(label, text), size, SIDES), look);

/** Whether it is one of those */
export const isOnGround = ({ look }: Candidate): boolean => look === ON_GROUND;

/** Of a name that may cover any lines: on a pill it covers no arrow head and no more lines, if that can be */
export function withPills(
  all: readonly Candidate[],
  pills: readonly Candidate[],
): readonly Candidate[] {
  if (pills.length === 0) return all;
  const isLast = ({ look }: Candidate) => !look.heads || look.most > PILL;
  return [
    ...all.filter((one) => !isLast(one)),
    ...pills,
    ...all.filter(isLast),
  ];
}

/** Whether a name stands there as it did before */
export const isLike = ({ spot }: Candidate, before: Spot): boolean =>
  spot.side === before.side &&
  spot.x1 === before.x1 &&
  spot.y1 === before.y1 &&
  spot.lines.join("\n") === before.lines.join("\n");

/**
 * All of a name that is cut, at the same side: on up to three lines, and from the zoom `late` on also on more. `folded`:
 * the name on so many lines
 */
export function wholesOf(
  { size }: Named,
  { spot, look }: Candidate,
  folded: ReturnType<typeof foldsOf>,
  late = Infinity,
  counts: readonly number[] = [...LINES, ...MORE_LINES],
): Candidate[] {
  const all = counts.flatMap((count) => {
    const block = folded(count);
    if (!block) return [];
    const one = spotAt(spot.side, block, size, look.beyond);
    return at([one], look);
  });
  return all.map((one) => ({
    ...{ ...one, cutTo: spot.lines },
    taken: one.spot.lines.length > LINES.length ? late : one.taken,
  }));
}

/** Where a name stood before, if that is one of these places, or all of what is cut there */
export function placeBefore(
  name: Named,
  candidates: readonly Candidate[],
  before: Spot,
  text: Text,
): readonly Candidate[] {
  const isBefore = (one: Candidate) => isLike(one, before);
  const same = candidates.filter(isBefore);
  if (same.length > 0 || isCut(name.label, before.lines)) return same;
  const folded = foldsOf(name.label, text);
  return candidates
    .filter(
      ({ spot }) => spot.side === before.side && isCut(name.label, spot.lines),
    )
    .flatMap((one) =>
      wholesOf(name, one, folded, Infinity, [before.lines.length]),
    )
    .filter(isBefore);
}

const NEARLY = 1 + 1e-6;

// So much closer it is tried again
const AGAIN = 1.1;

/** Where a name may stand at a zoom and closer, as far as other names are not in the way */
interface Asked {
  readonly under: Under;
  readonly index: number;
  readonly zoom: number;
  /** So many lines a name may cut at least, if any: close enough to read it that is better than none */
  readonly close: number;
}

// The first that cuts no line, or else the one that cuts the fewest, if that are not too many
function leastCut(
  { under, index, zoom, close }: Asked,
  free: readonly Candidate[],
): Candidate | undefined {
  const mostOf = ({ look }: Candidate) =>
    look.most > 0 && look !== NEAR_GROUND
      ? Math.max(look.most, close)
      : look.most;
  let [best, least]: [Candidate | undefined, number] = [undefined, Infinity];
  for (const one of free) {
    const enough = Math.min(least, mostOf(one) + 1);
    const { spot, look } = one;
    one.cut = under.linesUnder(index, spot, zoom, enough, look.others);
    if (one.cut > mostOf(one)) one.taken = zoom * AGAIN;
    if (one.cut < enough) [best, least] = [one, one.cut];
    if (least === 0) break;
  }
  return best;
}

// Those of one look that no node and no arrow head is in the way of
function freeOf(
  { under, index, zoom }: Asked,
  alike: readonly Candidate[],
): Candidate[] {
  const is = (value: number) => value <= zoom * NEARLY;
  const open = alike.filter(({ free, taken }) => is(taken) && !is(free));
  if (open.length > 0) {
    const spots = open.map(({ spot }) => spot);
    const last = under.until(index, spots, zoom, open[0].look);
    open.forEach((one, i) => {
      if (last[i] > zoom) one.taken = last[i];
      else one.free = zoom;
    });
  }
  return alike.filter(({ free, taken }) => is(taken) && is(free));
}

/** The best of these that nothing but a name is in the way of. All of one look are tried at once */
export function firstFree(
  asked: Asked,
  among: readonly Candidate[],
): Candidate | undefined {
  for (const look of new Set(among.map((one) => one.look))) {
    const alike = among.filter((one) => one.look === look);
    const found = leastCut(asked, freeOf(asked, alike));
    if (found) return found;
  }
  return undefined;
}

/** Where all of a name has free ground at a zoom: no line, no node and no arrow head */
export function freeSpots(
  { label, size }: Named,
  asked: Asked,
  text: Text,
): Spot[] {
  const { under, index, zoom } = asked;
  const spots = spotsOf([wholeOf(label, text)], size, SIDES).filter(
    (spot) => !under.isStuck(index, spot),
  );
  return freeOf(asked, at(spots, CLEAR))
    .map(({ spot }) => spot)
    .filter((spot) => under.linesUnder(index, spot, zoom, 1) === 0);
}

// Rows of names on one line may be a little closer than the height of their lines where the layout has them so. Names on
// two lines need more between them, or they are read as one text
const TIGHT = 0.83;
const BETWEEN = 3;

/** What a name takes there, as others keep away from it */
export const boxAt = (
  { x, y }: Place,
  { spot, promised }: Candidate,
): Spot & Place => {
  const isRow = spot.lines.length === 1;
  const h = isRow ? spot.h * (promised ? TIGHT : 1) : spot.h + BETWEEN;
  return { ...spot, x, y, h };
};
