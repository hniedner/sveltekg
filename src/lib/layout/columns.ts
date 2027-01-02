// Beside the middle of the radial layout: a column at each side, where every node has a row to itself, or both one after
// the other in a single one. Names, written outwards, meet neither another name nor a line from the middle.
import type { Kin } from "./kin.ts";
import type { Places } from "./place.ts";

export type Side = -1 | 1;

/** Where a node stands before the columns have a size: its side, its row from the top, its steps outwards */
export interface Slot {
  readonly kin: Kin;
  readonly side: Side;
  readonly row: number;
  readonly step: number;
}

export interface Columns {
  readonly slots: readonly Slot[];
  /** Of the longer one */
  readonly rows: number;
}

/** A node and all beyond it, each with its steps outwards, a whole family before the next: a row for each */
type Block = readonly Pick<Slot, "kin" | "step">[];

// `isOver`: every node is below its children, which stay in their order
function blockFrom(root: Kin, isOver = false): Block {
  const block: Pick<Slot, "kin" | "step">[] = [];
  // A chain of nodes may be longer than the engine's stack
  const stack = [{ kin: root, step: 1 }];
  for (let next = stack.pop(); next; next = stack.pop()) {
    block.push(next);
    const step = next.step + 1;
    const { children } = next.kin;
    const last = isOver ? children : [...children].reverse();
    last.forEach((kin) => stack.push({ kin, step }));
  }
  return isOver ? block.reverse() : block;
}

/** Neighbours of the middle with one relation to it */
interface Group {
  readonly members: readonly Kin[];
  readonly isBelow: boolean;
  /** Where that is settled: with several nodes in the middle it is that of the one they are joined to */
  readonly side?: Side | undefined;
  /** How far from the top its members stood before, if they did */
  readonly stood?: number;
  /** Of a large one that both sides share: the first half ends the left column, the other begins the right one */
  readonly isHalf?: boolean;
}

// Before a group, in rows: a heading has room there. A single one needs none
const HEADED = 1;
const SINGLE = 0.6;
// Of all rows, for a group that both sides share
const HALF = 0.6;
// So many rows have more room than names need
const FEW = 12;

/** The neighbours of the middle by their relation */
function groupsOf(middle: readonly Kin[]): Group[] {
  return middle.flatMap(({ children }, index) => {
    const groups = new Map<string, Kin[]>();
    for (const kin of children) {
      const group = groups.get(kin.relation);
      if (group) group.push(kin);
      else groups.set(kin.relation, [kin]);
    }
    const side = index < middle.length / 2 ? -1 : 1;
    return [...groups.values()].map((members) => ({
      members,
      isBelow: members[0].isBelow,
      side: middle.length > 1 ? side : undefined,
    }));
  });
}

const mean = (values: readonly number[]) =>
  values.reduce((a, b) => a + b, 0) / values.length;

// The parts of a group that stood at either side, with those that are new in the larger one
function asBefore(group: Group, before: Places): Group[] {
  const sideOf = (kin: Kin): Side | undefined => {
    const place = before.get(kin.id);
    return place && (place.x < 0 ? -1 : 1);
  };
  const parts = ([1, -1] as const)
    .map((side) => ({
      side,
      members: group.members
        .filter((kin) => sideOf(kin) === side)
        .sort((a, b) => before.get(b.id)!.y - before.get(a.id)!.y),
    }))
    .filter(({ members }) => members.length > 0)
    .sort((a, b) => b.members.length - a.members.length);
  if (parts.length === 0) return [group];
  const added = group.members.filter((kin) => sideOf(kin) === undefined);
  return parts.map(({ side, members }, i) => ({
    ...group,
    members: [...members, ...(i === 0 ? added : [])],
    ...{ side, stood: -mean(members.map(({ id }) => before.get(id)!.y)) },
  }));
}

/** How the groups are measured, in rows */
type Weigh = (group: Pick<Group, "members">) => number;

const total = (groups: readonly Group[], weigh: Weigh) =>
  groups.reduce((sum, group) => sum + weigh(group), 0);

type Sides = Readonly<Record<Side, Group[]>>;

// So much of it goes to the left, `least` members at least
function halved(
  group: Group,
  weigh: Weigh,
  most: number,
  least: number,
): Group[] {
  const { members } = group;
  let sum = HEADED;
  const fits = (kin: Kin) =>
    (sum += weigh({ members: [kin] }) - HEADED) <= most;
  const count = Math.max(least, members.filter(fits).length);
  const whole = { ...group, isHalf: true };
  return [
    { ...whole, members: members.slice(0, count), side: -1 as const },
    { ...whole, members: members.slice(count), side: 1 as const },
  ].filter((half) => half.members.length > 0);
}

// Those below the middle at the left, if there are others; then the largest first, each to the side that is shorter by then. One that is
// larger than all others is shared, and with `isEven` each that has no side yet, so that both sides are about as long
function shared(
  groups: readonly Group[],
  weigh: Weigh,
  isEven: boolean,
): Sides {
  const sides: Sides = { "-1": [], "1": [] };
  const all = total(groups, weigh);
  const isShared = ({ side, members }: Group) =>
    !side && members.length > 1 && (isEven || weigh({ members }) > HALF * all);
  const isMixed = groups.some(({ isBelow }) => !isBelow);
  const settled = ({ side, isBelow }: Group): Side | undefined =>
    side ?? (isBelow && isMixed ? -1 : undefined);
  const rank = (group: Group) => (settled(group) ? all : weigh(group));
  const sideFor = (group: Group): Side => {
    const side = settled(group);
    if (side) return side;
    return total(sides[1], weigh) > total(sides[-1], weigh) ? -1 : 1;
  };
  const halvesOf = (group: Group) =>
    isEven
      ? halved(group, weigh, all / 2 - total(sides[-1], weigh), 0)
      : halved(group, weigh, weigh(group) / 2, 1);
  for (const group of [...groups].sort((a, b) => rank(b) - rank(a)))
    for (const part of isShared(group) ? halvesOf(group) : [group])
      sides[sideFor(part)].push(part);
  return sides;
}

// How far down a group belongs: where it stood, or else what ranks below the middle and the first half of a large one
// after all others, and its other half before them
function downOf({ isBelow, side, isHalf, stood }: Group): number {
  if (stood !== undefined) return stood;
  if (isHalf) return side === 1 ? -Infinity : Infinity;
  return isBelow ? 1e12 : 1e10;
}

// From the top down, new ones the largest first
const downwards = (groups: readonly Group[], weigh: Weigh): Group[] =>
  [...groups].sort((a, b) => {
    const [first, second] = [downOf(a), downOf(b)];
    return first === second ? weigh(b) - weigh(a) : first - second;
  });

// In a single column the halves of a group are one again: only one group is ever shared
const goesOn = (last: Group, { isHalf }: Group) =>
  isHalf === true && last.isHalf === true;

// The rows of a column, one group after another
function stand(
  groups: readonly Group[],
  side: Side,
  blockOf: (kin: Kin) => Block,
  isOne: boolean,
): Columns {
  const puts: { block: Block; from: number }[] = [];
  const blocks = groups.map(({ members }) => members.map(blockOf));
  // The name of a node that others hang on stands over or under it, where rows are few
  const isFew = !isOne && blocks.flat(2).length <= FEW;
  let next = 0;
  blocks.forEach((own, index) => {
    if (index > 0 && !goesOn(groups[index - 1], groups[index]))
      next += own.length > 1 ? HEADED : SINGLE;
    own.forEach((block, i) => {
      if (i > 0 && isFew && block.length > 1) next += SINGLE;
      puts.push({ block, from: next });
      next += block.length;
    });
  });
  const slots = puts.flatMap(({ block, from }) => {
    // A node has its children on its outer side, where one that is opened moves the fewest others
    const isOver = !isOne && from + block.length / 2 < next / 2;
    const own = isOver ? blockFrom(block[0].kin, true) : block;
    return own.map((each, row) => ({ ...each, side, row: from + row }));
  });
  return { slots, rows: next };
}

/**
 * `isOne`: in a single column, first the left one; `before`: where the nodes stood, from the middle; `isEven`: those that
 * stood nowhere are shared between both sides
 */
export function columnsOf(
  middle: readonly Kin[],
  isOne: boolean,
  before: Places | undefined,
  isEven = false,
): Columns {
  const groups = groupsOf(middle).flatMap((group) =>
    before ? asBefore(group, before) : [group],
  );
  const blocks = new Map(
    groups.flatMap(({ members }) =>
      members.map((kin) => [kin, blockFrom(kin)] as const),
    ),
  );
  const blockOf = (kin: Kin) => blocks.get(kin)!;
  const weigh: Weigh = ({ members }) =>
    members.reduce((sum, kin) => sum + blockOf(kin).length, HEADED);
  const sides = shared(groups, weigh, isEven);
  const left = downwards(sides[-1], weigh);
  const right = downwards(sides[1], weigh);
  if (isOne) return stand([...left, ...right], 1, blockOf, true);
  const both = [
    stand(right, 1, blockOf, false),
    stand(left, -1, blockOf, false),
  ];
  const rows = Math.max(1, ...both.map((column) => column.rows));
  // Both sides are about the same middle
  const slots = both.flatMap((column) =>
    column.slots.map((slot) => {
      return { ...slot, row: slot.row + (rows - column.rows) / 2 };
    }),
  );
  return { slots, rows };
}
