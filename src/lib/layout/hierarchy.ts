import type { GraphData } from "../data.ts";
import type { GraphEdge, LayoutOptions } from "../types.ts";
import { placeNew } from "./place-new.js";
import type { Place, Places } from "./place.ts";

// Between neighbours of one rank, and between two ranks. A label is wide and low, so it depends on which way they lie
const UPRIGHT = { aside: 130, apart: 140 };
const LYING = { aside: 35, apart: 220 };
// More leaves of one parent than this stand in a block when the ranks lie one above the other: a row of them would be
// very wide. So far apart are its rows, and it is about so many times as wide as high
const MOST = 6;
const ROW = 50;
const WIDE = 1.6;
// How often the families are put in order again; more changes little
const ROUNDS = 4;

/** A node in its hierarchy */
interface Member {
  readonly id: string;
  readonly up: Member[];
  readonly down: Member[];
  /** Those of `down` that stand under this one: each node stands under one parent, one rank above it */
  readonly family: Member[];
  rank: number;
  column: number;
  /** In a block, from 0 */
  row: number;
}

// Whether an edge ranks its nodes: every edge does when no types are named; a loop never does
const ranks =
  (types: readonly string[] | undefined) =>
  ({ source, target, type = "" }: GraphEdge) =>
    source !== target && (types === undefined || types.includes(type));

// Each node with a ranking edge, and the nodes its edges lead to
function targets(edges: readonly GraphEdge[]): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  const of = (id: string) => {
    const set = found.get(id) ?? new Set();
    found.set(id, set);
    return set;
  };
  for (const { source, target } of edges) {
    of(source).add(target);
    of(target);
  }
  return found;
}

// The walks below keep their own stack: a chain of concepts may be longer than the engine's

// The members, joined along the edges but for those that would close a cycle
function join(leads: ReadonlyMap<string, ReadonlySet<string>>): Member[] {
  const members = new Map<string, Member>();
  const open = new Set<string>();
  const path: { member: Member; left: Iterator<string, undefined> }[] = [];
  const enter = (id: string): Member => {
    const member = {
      id,
      up: [],
      down: [],
      family: [],
      rank: 0,
      column: 0,
      row: 0,
    };
    members.set(id, member);
    open.add(id);
    path.push({ member, left: leads.get(id)!.values() });
    return member;
  };
  const step = ({ member, left }: (typeof path)[number]) => {
    const id = left.next().value;
    if (id === undefined) {
      open.delete(member.id);
      path.pop();
    } else if (!open.has(id)) {
      const parent = members.get(id) ?? enter(id);
      member.up.push(parent);
      parent.down.push(member);
    }
  };
  for (const id of leads.keys()) {
    if (!members.has(id)) enter(id);
    while (path.length > 0) step(path[path.length - 1]);
  }
  return [...members.values()];
}

// Ranks each member below all its parents, as near as that allows, and returns them parents first
function rank(members: readonly Member[]): Member[] {
  const waiting = new Map(members.map((member) => [member, member.up.length]));
  // Grows while it is walked
  const sorted = members.filter(({ up }) => up.length === 0);
  for (const parent of sorted)
    for (const child of parent.down) {
      child.rank = Math.max(child.rank, parent.rank + 1);
      const left = waiting.get(child)! - 1;
      waiting.set(child, left);
      if (left === 0) sorted.push(child);
    }
  return sorted;
}

// Puts each member under the first of its parents that is just above it
function group(sorted: readonly Member[]): void {
  for (const member of sorted)
    member.up
      .find((parent) => parent.rank === member.rank - 1)
      ?.family.push(member);
}

// A leaf with a second parent has an edge that would cross the block
const isPlain = ({ up, down }: Member) =>
  down.length === 0 && new Set(up).size === 1;

// Puts the leaves of a family in rows from a column on, every other row half a column aside: so the edges to the rows
// below pass between the nodes above. Answers with the column after the block
function block(leaves: readonly Member[], from: number): number {
  const across = Math.ceil(
    Math.sqrt((WIDE * ROW * leaves.length) / UPRIGHT.aside),
  );
  leaves.forEach((leaf, index) => {
    leaf.row = Math.floor(index / across);
    leaf.column = from + (index % across) + (leaf.row % 2) / 2;
  });
  return from + across + 0.5;
}

// The leaves of a family that stand in a block
function blocked({ family }: Member, blocks: boolean): readonly Member[] {
  const plain = blocks ? family.filter(isPlain) : [];
  return plain.length > MOST ? plain : [];
}

const middleOf = (family: readonly Member[]): number => {
  const [first, last] = family.reduce(
    ([least, most], { column }) => [
      Math.min(least, column),
      Math.max(most, column),
    ],
    [Infinity, -Infinity],
  );
  return (first + last) / 2;
};

// Gives each member that has no family a column of its own or a place in a block, and any other the middle of its
// family's
function columns(roots: readonly Member[], blocks: boolean): void {
  let next = 0;
  const path: { member: Member; left: Member[] }[] = [];
  const enter = (member: Member) => {
    const leaves = blocked(member, blocks);
    if (leaves.length > 0) next = block(leaves, next);
    const inBlock = new Set(leaves);
    const left = member.family.filter((child) => !inBlock.has(child));
    path.push({ member, left: left.reverse() });
  };
  const leave = ({ family }: Member) =>
    family.length > 0 ? middleOf(family) : next++;
  for (const root of roots) {
    enter(root);
    while (path.length > 0) {
      const { member, left } = path[path.length - 1];
      const child = left.pop();
      if (child) enter(child);
      else {
        member.column = leave(member);
        path.pop();
      }
    }
  }
}

// How far down each rank begins, below all rows of the one before it
function depths(members: readonly Member[], apart: number): number[] {
  const rows: number[] = [];
  for (const { rank, row } of members)
    rows[rank] = Math.max(rows[rank] ?? 0, row);
  let at = 0;
  return rows.map((last) => {
    const from = at;
    at += apart + ROW * last;
    return from;
  });
}

// Puts each family in the order of where its members' own neighbours and those of all below them stand, so that edges
// to other parents cross less
function order(sorted: readonly Member[]): void {
  const pull = new Map<Member, { sum: number; count: number }>();
  const mean = (member: Member) => {
    const { sum, count } = pull.get(member)!;
    return sum / count;
  };
  for (const member of [...sorted].reverse()) {
    const near = [...member.up, ...member.down, member];
    const own = near.reduce((sum, { column }) => sum + column, 0) / near.length;
    const below = member.family.map((child) => pull.get(child)!);
    pull.set(member, {
      sum: below.reduce((total, { sum }) => total + sum, own),
      count: below.reduce((total, { count }) => total + count, 1),
    });
    member.family.sort((a, b) => mean(a) - mean(b));
  }
}

const TURNED: Record<
  NonNullable<LayoutOptions["direction"]>,
  (along: number, up: number) => Place
> = {
  BT: (along, up) => ({ x: along, y: up }),
  TB: (along, up) => ({ x: along, y: -up }),
  LR: (along, up) => ({ x: up, y: -along }),
  RL: (along, up) => ({ x: -up, y: -along }),
};

/**
 * Ranks along the edges, every parent beyond all its children, and draws each node under one of its parents as a tree
 * is drawn, many leaves of one parent in a block. A node without a ranking edge goes near a neighbour, or in rows below the ranks.
 */
export function hierarchy(
  data: GraphData,
  { hierarchyTypes, direction = "BT" }: LayoutOptions,
): Places {
  const sorted = rank(join(targets(data.edges.filter(ranks(hierarchyTypes)))));
  group(sorted);
  const roots = sorted.filter(({ rank }) => rank === 0);
  const isUpright = direction === "BT" || direction === "TB";
  const { aside, apart } = isUpright ? UPRIGHT : LYING;
  columns(roots, isUpright);
  for (let round = 0; round < ROUNDS; round += 1) {
    order(sorted);
    columns(roots, isUpright);
  }
  const turned = TURNED[direction];
  const from = depths(sorted, apart);
  return placeNew(
    data,
    new Map(
      sorted.map(({ id, column, rank, row }) => [
        id,
        turned(aside * column, -from[rank] - ROW * row),
      ]),
    ),
  );
}
