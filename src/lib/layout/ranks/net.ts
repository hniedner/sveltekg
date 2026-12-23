// The ranks of a hierarchy: every edge that ranks leads one or more ranks up.
import type { GraphData } from "../../data.ts";
import type { GraphEdge } from "../../types.ts";
import { endsOf } from "./form.js";
import { listsFor, parts, sorted, walk } from "./parts.js";

/** Nodes by their number in the data. A link leads between a node and one of a later rank, once for each such pair */
export interface Net {
  readonly up: readonly number[][];
  readonly down: readonly number[][];
  /** From 0 */
  readonly rank: readonly number[];
  /** By node: how many of `up`, the first of them, it hangs under by edges that rank */
  readonly ranked: readonly number[];
  /** By node, those of its rank that it is joined with, of each two at the later one in the data */
  readonly beside: readonly number[][];
  /** By node: the type of the edge that holds it, where that does not rank */
  readonly held: readonly (string | undefined)[];
}

export type Pair = readonly [source: number, target: number, type: string];

export type Links = Pick<Net, "up" | "down">;

/** The edges as pairs of numbers, those that rank and the others. A loop says nothing */
function pairsOf(
  { nodes, edges }: GraphData,
  types: readonly string[] | undefined,
): { ranking: Pair[]; others: Pair[] } {
  const numbers = new Map(nodes.map(({ id }, index) => [id, index]));
  const ranks = ({ type = "" }: GraphEdge) =>
    types === undefined || types.includes(type);
  const ranking: Pair[] = [];
  const others: Pair[] = [];
  for (const edge of edges)
    if (edge.source !== edge.target)
      (ranks(edge) ? ranking : others).push([
        numbers.get(edge.source)!,
        numbers.get(edge.target)!,
        edge.type ?? "",
      ]);
  return { ranking, others };
}

// The links along the pairs but for those that would close a cycle: they lead to one that the walk has yet to leave
function acyclic(count: number, pairs: readonly Pair[]): Links {
  const leads = listsFor(count);
  for (const [source, target] of pairs) leads[source].push(target);
  const left = leads.map(() => 0);
  let last = 0;
  const walked = walk(
    [...leads.keys()],
    (at) => leads[at],
    (at) => (left[at] = last += 1),
  );
  const up = leads.map((all, at) =>
    [...new Set(all)].filter((to) => left[to] < left[at]),
  );
  const down = listsFor(count);
  for (const at of walked) for (const to of up[at]) down[to].push(at);
  return { up, down };
}

// Each node below all its parents, as near as that allows; then one with more children than parents goes down to them,
// which makes the edges shorter
function ranksIn({ up, down }: Links): number[] {
  const order = sorted(down);
  const rank = up.map(() => 0);
  for (const at of order)
    for (const child of down[at])
      rank[child] = Math.max(rank[child], rank[at] + 1);
  for (const at of order.reverse())
    if (up[at].length < down[at].length)
      rank[at] = endsOf(down[at].map((child) => rank[child]))[0] - 1;
  return rank;
}

// Links along the pairs that have none, from the earlier rank to the later: those that do not rank, and those that would
// close a cycle. Answers with the types of those that hold a node
function linkRest(
  { up, down }: Links,
  rank: readonly number[],
  pairs: readonly Pair[],
): (string | undefined)[] {
  const held: (string | undefined)[] = up.map(() => undefined);
  const isAlone = up.map((over, at) => over.length + down[at].length === 0);
  pairs.forEach(([source, target, type]) => {
    const [over, under] = [source, target].sort((a, b) => rank[a] - rank[b]);
    const isNew = rank[over] < rank[under] && !up[under].includes(over);
    if (!isNew) return;
    up[under].push(over);
    down[over].push(under);
    if (isAlone[under]) held[under] ??= type;
  });
  return held;
}

/** The ranks along the edges of these types, or of all. What is joined by other edges only stands beside it */
export function netOf(
  data: GraphData,
  types: readonly string[] | undefined,
): Net {
  const { ranking, others } = pairsOf(data, types);
  const links = acyclic(data.nodes.length, ranking);
  const rank = parts(links, ranksIn(links), others);
  const ranked = links.up.map(({ length }) => length);
  const held = linkRest(links, rank, [...ranking, ...others]);
  const beside = listsFor(rank.length);
  for (const [source, target] of others)
    if (rank[source] === rank[target])
      beside[Math.max(source, target)].push(Math.min(source, target));
  return { ...links, rank, ranked, beside, held };
}
