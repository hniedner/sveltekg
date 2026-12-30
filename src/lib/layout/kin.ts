// Who belongs where around the middle of the radial layout.
import { Numbers, type GraphData } from "../data.js";
import type { GraphEdge, LayoutOptions } from "../types.ts";

/** A node in the tree that the layout draws: every node but those in the middle under one other */
export interface Kin {
  readonly id: string;
  readonly parent: Kin | undefined;
  readonly children: Kin[];
  /** By what it hangs on its parent: the type of the edge and which way it leads */
  readonly relation: string;
  /** The parent ranks above it */
  readonly isBelow: boolean;
}

export interface Family {
  readonly middle: readonly Kin[];
  /** Above the middle, nearest first: what it ranks under, step by step */
  readonly above: readonly Kin[];
  /** Beyond reach */
  readonly rest: readonly string[];
}

interface Way {
  readonly to: string;
  readonly edge: GraphEdge;
  /** Along the edge, from its source to its target */
  readonly isAlong: boolean;
}

// More above the middle than this would need more room than there is: they stand beside it as all others do
const MOST_ABOVE = 40;

export const ranksBy = ({ hierarchyTypes }: LayoutOptions) => {
  const types = hierarchyTypes && new Set(hierarchyTypes);
  return ({ source, target, type = "" }: GraphEdge) =>
    source !== target && (!types || types.has(type));
};

function waysOf({ nodes, edges }: GraphData): Map<string, Way[]> {
  const ways = new Map(nodes.map(({ id }) => [id, [] as Way[]]));
  for (const edge of edges) {
    ways.get(edge.source)!.push({ to: edge.target, edge, isAlong: true });
    ways.get(edge.target)!.push({ to: edge.source, edge, isAlong: false });
  }
  return ways;
}

/** The nodes that the middle leads to along ranking edges */
function ancestors(
  middle: readonly string[],
  ways: ReadonlyMap<string, readonly Way[]>,
  ranks: (edge: GraphEdge) => boolean,
): Set<string> {
  const found = new Set(middle);
  // Grows while it is walked
  for (const id of found)
    for (const { to, edge, isAlong } of ways.get(id)!)
      if (isAlong && ranks(edge)) found.add(to);
  middle.forEach((id) => found.delete(id));
  return found;
}

// Whether more hangs on those above the middle alone than there are of them: it would need more room than they do
function isCrowded(
  { nodes }: GraphData,
  center: readonly string[],
  above: ReadonlySet<string>,
  ways: ReadonlyMap<string, readonly Way[]>,
): boolean {
  const reach = (from: Iterable<string>, isOpen: (id: string) => boolean) => {
    const found = new Set(from);
    // Grows while it is walked
    for (const id of found)
      for (const { to } of ways.get(id)!) if (isOpen(to)) found.add(to);
    return found;
  };
  if (nodes.length <= 2 * above.size) return false;
  const beside = reach(center, (id) => !above.has(id));
  const all = reach([...center, ...above], () => true);
  return all.size - beside.size > 2 * above.size;
}

// The tree, from the middle outwards
class Tree {
  readonly #kin = new Map<string, Kin>();
  readonly #ways: ReadonlyMap<string, readonly Way[]>;
  readonly #types = new Numbers();

  constructor(ways: ReadonlyMap<string, readonly Way[]>) {
    this.#ways = ways;
  }

  has(id: string): boolean {
    return this.#kin.has(id);
  }

  root(id: string): Kin {
    const own = {
      id,
      parent: undefined,
      children: [],
      relation: "",
      isBelow: false,
    };
    this.#kin.set(id, own);
    return own;
  }

  #add(parent: Kin, way: Way, isRank: boolean): Kin {
    const { to: id, edge, isAlong } = way;
    const own = {
      id,
      parent,
      children: [],
      relation: `${isAlong ? ">" : "<"} ${this.#types.of(edge.type ?? "")}`,
      isBelow: isRank && !isAlong,
    };
    this.#kin.set(id, own);
    parent.children.push(own);
    return own;
  }

  /** Every node that is reached the allowed ways, step by step, under the one that reaches it first */
  walk(
    from: readonly Kin[],
    isAllowed: (way: Way) => boolean,
    ranks: (edge: GraphEdge) => boolean,
  ): Kin[] {
    const found = [...from];
    // Grows while it is walked
    for (const each of found) {
      const ways = this.#ways.get(each.id)!.filter(isAllowed);
      for (const way of ways)
        if (!this.has(way.to))
          found.push(this.#add(each, way, ranks(way.edge)));
    }
    return found.slice(from.length);
  }
}

/**
 * Puts every node under the one that reaches it first, and tells which stand above the middle. `isUp`: whether any do,
 * where that is known. `isOne`: all stands in one column, which has room for whatever hangs on those above: among its
 * children a parent would read as one of them
 */
export function familyOf(
  data: GraphData,
  center: readonly string[],
  options: LayoutOptions,
  isUp?: boolean,
  isOne = false,
): Family {
  const ways = waysOf(data);
  const ranks = ranksBy(options);
  const above = ancestors(center, ways, ranks);
  const hasRoom = () =>
    above.size <= MOST_ABOVE &&
    (isOne || !isCrowded(data, center, above, ways));
  if (!(isUp ?? hasRoom())) above.clear();
  const tree = new Tree(ways);
  const middle = center.map((id) => tree.root(id));
  tree.walk(middle, ({ to }) => !above.has(to), ranks);
  const isOver = ({ to, edge, isAlong }: Way) =>
    above.has(to) && isAlong && ranks(edge);
  const over = tree.walk(middle, isOver, ranks);
  // What hangs on those alone
  const more = tree.walk(over, () => true, ranks);
  return {
    middle,
    above: [...over, ...more],
    rest: data.nodes.map(({ id }) => id).filter((id) => !tree.has(id)),
  };
}

/** Under which other node each is drawn */
export function parentsOf({ middle, above }: Family): Map<string, string> {
  const parents = new Map<string, string>();
  const known = new Set([...middle, ...above]);
  // Grows while it is walked
  for (const kin of known) {
    if (kin.parent) parents.set(kin.id, kin.parent.id);
    kin.children.forEach((child) => known.add(child));
  }
  return parents;
}
