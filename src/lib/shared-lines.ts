// The piece that lines have in common where they leave a box together: the one drawn last would give it its colour, as if
// it spoke for all of them. Where they look different it has the plain look of edges, and each has its own from where it
// parts from the others. It goes by how the lines run and not by the layout.
import type { Rgb } from "./colours.ts";
import { AGAIN } from "./edge-look.js";
import { cornersOf } from "./layout/line.js";
import { isAside, pointsOf } from "./edge-line.js";
import type { DrawnEdge, DrawnGraph, Ranks } from "./graph.ts";
import type { Place } from "./layout/place.ts";

/** How much of a line is in common with others, as shares of its length from each of its ends */
export interface Shared {
  readonly source: number;
  readonly target: number;
  /** Of the plain edges, on what the graph is drawn on */
  readonly color: Rgb;
}
type End = "source" | "target";

/** A straight piece of a line: lines of one way run on each other, as far as the shorter of them goes */
interface Piece {
  readonly way: string;
  readonly long: number;
}

/** What of a line leads away from one end: level out of its box, and for one that goes round also up or down its lane */
interface Stem extends Piece {
  readonly lane?: Piece;
}

const ofRanks = (
  ranks: Ranks,
  end: End,
  at: Place,
  other: Place,
): Stem | undefined => {
  const { along, from, to, lean } = ranks;
  const run = other[along] - at[along];
  const part = end === "source" ? from : 1 - to;
  // One beside others with both its ends is a line of its own, and one that leans is straight nowhere
  if (isAside(ranks) || lean || part <= 0) return undefined;
  return { way: `${along} ${Math.sign(run)}`, long: part * Math.abs(run) };
};

function ofRound(round: number, source: Place, target: Place, at: Place): Stem {
  const [, { x }] = cornersOf(round, source, target);
  const up = (at === source ? target : source).y - at.y;
  return {
    way: `x ${Math.sign(x - at.x)}`,
    long: Math.abs(at.x - x),
    lane: { way: `${Math.round(x)} ${Math.sign(up)}`, long: Math.abs(up) },
  };
}

function stemOf(
  { path, ranks, round }: DrawnEdge,
  end: End,
  source: Place,
  target: Place,
): Stem | undefined {
  const [at, other] = end === "source" ? [source, target] : [target, source];
  if (path === "ranks") return ofRanks(ranks!, end, at, other);
  return path === "round" ? ofRound(round!, source, target, at) : undefined;
}

interface Member extends Stem {
  readonly key: string;
  readonly end: End;
  readonly look: string;
}

function sorted<Item>(all: readonly Item[], by: (item: Item) => string) {
  const groups = new Map<string, Item[]>();
  for (const item of all) {
    const there = groups.get(by(item));
    if (there) there.push(item);
    else groups.set(by(item), [item]);
  }
  return groups.values();
}

// By box and way, the lines that leave there
function groupsIn(graph: DrawnGraph): Iterable<Member[]> {
  const all: (Member & { readonly id: string })[] = [];
  graph.forEachEdge((key, edge, from, to, source, target) => {
    const ends = [
      ["source", from, source],
      ["target", to, target],
    ] as const;
    for (const [end, id, node] of ends) {
      const stem = node.box && stemOf(edge, end, source, target);
      if (stem) all.push({ ...stem, id, key, end, look: edge.look });
    }
  });
  return sorted(all, ({ id, way }) => `${id} ${way}`);
}

// Answers how far a line has one of another look on it: the longest of all, or where that looks the same, of the others
function amongOthers(
  all: readonly Member[],
  longOf: (member: Member) => number,
): (member: Member) => number {
  const longest = (some: readonly Member[]) =>
    some.reduce<Member | undefined>(
      (most, one) => (most && longOf(most) >= longOf(one) ? most : one),
      undefined,
    );
  const first = longest(all);
  const second = longest(all.filter(({ look }) => look !== first?.look));
  return (member) => {
    const other = member.look === first?.look ? second : first;
    return other ? Math.min(longOf(member), longOf(other)) : 0;
  };
}

// Of the lines that leave a box to one side, how much of each is in common with one that looks different
function* commonIn(all: readonly Member[]): Iterable<[Member, number]> {
  const level = amongOthers(all, ({ long }) => long);
  for (const member of all) yield [member, level(member)];
  const turning = all.filter(({ lane }) => lane);
  for (const some of sorted(turning, ({ lane }) => lane!.way)) {
    const along = amongOthers(some, ({ lane }) => lane!.long);
    for (const member of some)
      if (along(member) > 0) yield [member, member.long + along(member)];
  }
}

const lengthOf = (edge: DrawnEdge, source: Place, target: Place): number => {
  const points = pointsOf(source, target, edge);
  let long = 0;
  for (let i = 2; i < points.length; i += 2)
    long += Math.hypot(
      points[i] - points[i - 2],
      points[i + 1] - points[i - 1],
    );
  return long;
};

const shareOf = (graph: DrawnGraph, key: string, common: number) => {
  const [source, target] = graph
    .extremities(key)
    .map((id) => graph.getNodeAttributes(id));
  // Nothing where both ends are at one place
  return common / (lengthOf(graph.getEdgeAttributes(key), source, target) || 1);
};

function foundIn(graph: DrawnGraph): Map<string, Omit<Shared, "color">> {
  const found = new Map<string, Record<End, number>>();
  for (const all of groupsIn(graph))
    for (const [{ key, end }, common] of commonIn(all)) {
      if (common === 0) continue;
      const before = found.get(key) ?? { source: 0, target: 0 };
      found.set(key, { ...before, [end]: shareOf(graph, key, common) });
    }
  return found;
}

const isSame = (a: Shared | undefined, b: Shared | undefined) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

/** To be called when the lines of a graph are others, or its nodes stand elsewhere */
export function shareLines(graph: DrawnGraph): void {
  const found = foundIn(graph);
  const sharedOf = (key: string, { plain }: DrawnEdge): Shared | undefined => {
    const shares = found.get(key);
    return shares && plain && { ...shares, color: plain };
  };
  const isOther = (key: string, edge: DrawnEdge) =>
    !isSame(edge.shared, sharedOf(key, edge));
  if (!graph.someEdge(isOther)) return;
  graph.updateEachEdgeAttributes(
    (key, edge) =>
      isOther(key, edge) ? { ...edge, shared: sharedOf(key, edge) } : edge,
    AGAIN,
  );
}
