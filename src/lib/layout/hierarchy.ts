import type { GraphData } from "../data.ts";
import type { GraphEdge, LayoutOptions } from "../types.ts";
import { placeNew } from "./place-new.js";
import type { Place, Places } from "./place.ts";

// Between neighbours of one rank, and between two ranks
const ASIDE = 130;
const APART = 140;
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
    const member = { id, up: [], down: [], family: [], rank: 0, column: 0 };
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

// Gives each member that has no family a column of its own, and any other the middle of its family's
function columns(roots: readonly Member[]): void {
  let next = 0;
  const path = [...roots].reverse().map((member) => ({ member, seen: 0 }));
  while (path.length > 0) {
    const top = path[path.length - 1];
    const { family } = top.member;
    if (top.seen < family.length) {
      path.push({ member: family[top.seen], seen: 0 });
      top.seen += 1;
    } else {
      top.member.column =
        family.length > 0
          ? (family[0].column + family[family.length - 1].column) / 2
          : next++;
      path.pop();
    }
  }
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
 * is drawn. A node without a ranking edge goes near a neighbour, or in rows below the ranks.
 */
export function hierarchy(
  data: GraphData,
  { hierarchyTypes, direction = "BT" }: LayoutOptions,
): Places {
  const sorted = rank(join(targets(data.edges.filter(ranks(hierarchyTypes)))));
  group(sorted);
  const roots = sorted.filter(({ rank }) => rank === 0);
  columns(roots);
  for (let round = 0; round < ROUNDS; round += 1) {
    order(sorted);
    columns(roots);
  }
  const turned = TURNED[direction];
  return placeNew(
    data,
    new Map(
      sorted.map(({ id, column, rank }) => [
        id,
        turned(ASIDE * column, -APART * rank),
      ]),
    ),
  );
}
