// Which layout `auto` stands for, by the data alone:
// 1. One node is joined to more than half of the others, three at least: `radial`. Such a graph is one node and what is
//    known of it, and in any other picture its neighbours stand in one long row. With two it is a chain.
// 2. Otherwise `hierarchy` where most edges rank, by `hierarchyTypes`, or all of them are nearly a tree: no circle, and
//    hardly more edges than nodes. What ranks is then the outline of the graph.
// 3. Everything else is `force`, which takes nothing for granted.
import type { GraphData } from "../data.ts";
import type {
  GraphEdge,
  GraphLayout,
  LayoutOptions,
  ResolvedLayout,
} from "../types.ts";

// A node with fewer neighbours is in a chain
const STAR = 3;
// So many edges for each that a tree has
const TREE = 1.25;

type Near = ReadonlyMap<string, ReadonlySet<string>>;

// The nodes that each leads to, once and without itself
function leads({ nodes }: GraphData, edges: readonly GraphEdge[]): Near {
  const to = new Map(nodes.map(({ id }) => [id, new Set<string>()]));
  for (const { source, target } of edges)
    if (source !== target) to.get(source)!.add(target);
  return to;
}

function isStar(data: GraphData): boolean {
  const back = data.edges.map((edge) => ({
    source: edge.target,
    target: edge.source,
  }));
  const joined = leads(data, [...data.edges, ...back]);
  const most = [...joined.values()].reduce(
    (a, { size }) => Math.max(a, size),
    0,
  );
  return most >= STAR && 2 * most > data.nodes.length - 1;
}

// Takes away what nothing leads to, again and again: a circle is left
function hasCircle(to: Near): boolean {
  const waiting = new Map([...to.keys()].map((id) => [id, 0]));
  to.forEach((ends) =>
    ends.forEach((id) => waiting.set(id, waiting.get(id)! + 1)),
  );
  // It grows while it is walked
  const free = [...to.keys()].filter((id) => waiting.get(id) === 0);
  for (const id of free)
    for (const next of to.get(id)!) {
      const left = waiting.get(next)! - 1;
      waiting.set(next, left);
      if (left === 0) free.push(next);
    }
  return free.length < to.size;
}

function isTree(data: GraphData): boolean {
  const to = leads(data, data.edges);
  const count = [...to.values()].reduce((sum, { size }) => sum + size, 0);
  return count > 0 && count <= TREE * (data.nodes.length - 1) && !hasCircle(to);
}

const isRanked = (
  { edges }: GraphData,
  types: readonly string[] | undefined = [],
): boolean => {
  const named = new Set(types);
  return (
    2 * edges.filter(({ type = "" }) => named.has(type)).length > edges.length
  );
};

export function automatic(
  data: GraphData,
  { hierarchyTypes }: LayoutOptions,
): ResolvedLayout {
  if (isStar(data)) return "radial";
  return isRanked(data, hierarchyTypes) || isTree(data) ? "hierarchy" : "force";
}

const NAMES: Record<ResolvedLayout, true> = {
  hierarchy: true,
  radial: true,
  force: true,
  concentric: true,
  grid: true,
};

const isLayout = (name: GraphLayout): name is ResolvedLayout =>
  Object.hasOwn(NAMES, name);

/** The layout that `name` stands for with this data; a name that is none of them, as from an address, is `auto` */
export const resolve = (
  data: GraphData,
  name: GraphLayout,
  options: LayoutOptions,
): ResolvedLayout => (isLayout(name) ? name : automatic(data, options));
