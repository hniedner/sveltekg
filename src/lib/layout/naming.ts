// What a layout tells of the names of its nodes: which come first, and where they have room.
import type { GraphData } from "../data.ts";
import type { Drawn, NameRoom } from "./drawn.ts";
import { neighbours } from "./place.js";

export interface Naming {
  /** The ids of all nodes, the most important first */
  readonly order: readonly string[];
  /** By id, how many nodes are above it in the picture; without them no name counts for more than another */
  readonly ranks: ReadonlyMap<string, number>;
  /** The node through which another one hangs in the picture */
  readonly parents: ReadonlyMap<string, string>;
  /** By id, where the layout has left room for a name: it stands there and nowhere else */
  readonly rooms?: ReadonlyMap<string, NameRoom> | undefined;
}

// How many nodes hang below each
function sizes(order: readonly string[], parents: ReadonlyMap<string, string>) {
  const size = new Map(order.map((id) => [id, 1]));
  for (const id of [...order].reverse()) {
    const parent = parents.get(id);
    if (parent !== undefined)
      size.set(parent, size.get(parent)! + size.get(id)!);
  }
  return size;
}

function levels(
  order: readonly string[],
  parents: ReadonlyMap<string, string>,
) {
  const level = new Map<string, number>();
  for (const id of order) {
    const parent = parents.get(id);
    level.set(id, parent === undefined ? 0 : level.get(parent)! + 1);
  }
  return level;
}

// By their levels, and of one level those first that have the most below them. Parents come first in it already
function sorted(order: string[], parents: ReadonlyMap<string, string>) {
  const [ranks, size] = [levels(order, parents), sizes(order, parents)];
  order.sort(
    (a, b) => ranks.get(a)! - ranks.get(b)! || size.get(b)! - size.get(a)!,
  );
  return { order, ranks };
}

// The nodes of a layout that has put each under one other, those before what stands under them
function along(
  { nodes }: GraphData,
  parents: ReadonlyMap<string, string>,
): Pick<Naming, "order" | "ranks"> {
  const under = new Map(nodes.map(({ id }) => [id, [] as string[]]));
  parents.forEach((parent, id) => under.get(parent)?.push(id));
  // It grows while it is walked
  const order = nodes.map(({ id }) => id).filter((id) => !parents.has(id));
  for (const id of order)
    for (const next of under.get(id) ?? []) order.push(next);
  return sorted(order, parents);
}

/** By what the layout has drawn, or else hubs first. `data` may be less than was laid out */
export function namingOf(
  data: GraphData,
  { parents: drawn, names }: Partial<Drawn> = {},
): Naming {
  if (!drawn) {
    const near = neighbours(data);
    const order = [...near.keys()].sort(
      (a, b) => near.get(b)!.length - near.get(a)!.length,
    );
    return { order, ranks: new Map(), parents: new Map() };
  }
  const there = new Set(data.nodes.map(({ id }) => id));
  const parents = new Map(
    [...drawn].filter(([id, parent]) => there.has(id) && there.has(parent)),
  );
  return { ...along(data, parents), parents, rooms: names };
}
