// The parts of a graph that ranking edges hold together. One that hangs on another by other edges only stands in later
// ranks than what it hangs on: its nodes are no roots.
import { endsOf, largestOf } from "./form.js";
import type { Links, Pair } from "./net.ts";

export const listsFor = (count: number): number[][] =>
  Array.from({ length: count }, () => []);

/** What is reached from these, each before all that it leads to for the first time. `leave`: called after all of that */
export function walk(
  from: readonly number[],
  next: (at: number) => readonly number[],
  leave?: (at: number) => void,
): number[] {
  const seen = new Set<number>();
  // It keeps its own stack: a chain of concepts may be longer than the engine's. `~at` is there to leave it
  const path = [...from].reverse();
  const visit = (at: number) => {
    if (seen.has(at)) return;
    seen.add(at);
    path.push(~at, ...[...next(at)].reverse());
  };
  for (let at = path.pop(); at !== undefined; at = path.pop()) {
    if (at < 0) leave?.(~at);
    else visit(at);
  }
  return [...seen];
}

/** All numbers, each after those that lead to it */
export function sorted(leads: readonly (readonly number[])[]): number[] {
  const waiting = new Int32Array(leads.length);
  for (const to of leads.flat()) waiting[to] += 1;
  // Grows while it is walked
  const all = leads.flatMap((_, one) => (waiting[one] === 0 ? [one] : []));
  for (const one of all)
    for (const to of leads[one]) if (--waiting[to] === 0) all.push(to);
  return all;
}

export function groupsOf<Of, Key>(
  all: readonly Of[],
  keyOf: (one: Of) => Key,
): Map<Key, Of[]> {
  const groups = new Map<Key, Of[]>();
  for (const one of all) {
    const key = keyOf(one);
    const group = groups.get(key) ?? [];
    groups.set(key, group);
    group.push(one);
  }
  return groups;
}

/** The number of its part for each node, and the nodes of each part */
export function split(near: readonly (readonly number[])[]): {
  readonly of: readonly number[];
  readonly all: readonly number[][];
} {
  const of = near.map(() => -1);
  const all: number[][] = [];
  near.forEach((_, start) => {
    if (of[start] >= 0) return;
    const part = walk([start], (at) => near[at]);
    for (const at of part) of[at] = all.length;
    all.push(part);
  });
  return { of, all };
}

/** Moves whole parts, the largest first, then what is joined to those that are placed. Answers with the new ranks */
export function parts(
  { up, down }: Links,
  rank: readonly number[],
  others: readonly Pair[],
): number[] {
  const { of, all } = split(up.map((over, at) => [...over, ...down[at]]));
  const moved: number[] = [];
  // By node, those at the other ends
  const joined = listsFor(rank.length);
  for (const [source, target] of others) {
    joined[source].push(target);
    joined[target].push(source);
  }

  // Below the lowest of all that it hangs on. Answers with its nodes, if it was not placed before
  const place = (part: number) => {
    const nodes = all[part];
    if (moved[nodes[0]] !== undefined) return [];
    const [first] = endsOf(nodes.map((at) => rank[at]));
    const above = nodes
      .flatMap((at) => joined[at])
      .map((end) => moved[end] ?? -1);
    const last = largestOf(above, -1);
    for (const at of nodes) moved[at] = rank[at] - first + last + 1;
    return nodes;
  };
  const bySize = (a: number, b: number) => all[b].length - all[a].length;
  for (const start of [...all.keys()].sort(bySize)) {
    // Grows while it is walked
    const queue = [...place(start)];
    for (const at of queue)
      for (const end of joined[at]) queue.push(...place(of[end]));
  }
  return moved;
}
