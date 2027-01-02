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

/** What of a line leads away from one end before it turns to the other, and with which lines it may be the same */
interface Stem {
  readonly way: string;
  readonly long: number;
  /** All of it is left to the others, also where the last one runs on alone */
  readonly isTrunk: boolean;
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
  const way = `${along} ${Math.sign(run)}`;
  return { way, long: part * Math.abs(run), isTrunk: false };
};

// Out to its lane, and up or down that to where it turns in
function ofRound(round: number, source: Place, target: Place, at: Place): Stem {
  const [, { x }] = cornersOf(round, source, target);
  const other = at === source ? target : source;
  const long = Math.abs(at.x - x) + Math.abs(other.y - at.y);
  const way = `round ${Math.round(x)} ${Math.sign(other.y - at.y)}`;
  return { way, long, isTrunk: true };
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

// By box and way, the lines that leave there
function groupsIn(graph: DrawnGraph): Iterable<Member[]> {
  const groups = new Map<string, Member[]>();
  const add = (group: string, member: Member) => {
    const there = groups.get(group);
    if (there) there.push(member);
    else groups.set(group, [member]);
  };
  graph.forEachEdge((key, edge, from, to, source, target) => {
    const ends = [
      ["source", from, source],
      ["target", to, target],
    ] as const;
    for (const [end, id, node] of ends) {
      const stem = node.box && stemOf(edge, end, source, target);
      if (stem)
        add(`${id} ${stem.way}`, { ...stem, key, end, look: edge.look });
    }
  });
  return groups.values();
}

const isMixed = (all: readonly Member[]) =>
  all.some(({ look }) => look !== all[0].look);

// Of a straight piece no more than others have too: one that leads on alone is its own
function commonOf(
  { long, isTrunk }: Member,
  [first, second]: readonly number[],
): number {
  if (isTrunk) return long;
  return Math.min(long, long === first ? second : first);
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

function foundIn(graph: DrawnGraph): Map<string, Omit<Shared, "color">> {
  const found = new Map<string, Record<End, number>>();
  for (const all of groupsIn(graph)) {
    if (!isMixed(all)) continue;
    const longest = all.map(({ long }) => long).sort((a, b) => b - a);
    for (const member of all) {
      const { key, end } = member;
      const ends = graph
        .extremities(key)
        .map((id) => graph.getNodeAttributes(id));
      const whole = lengthOf(graph.getEdgeAttributes(key), ends[0], ends[1]);
      const before = found.get(key) ?? { source: 0, target: 0 };
      const share = commonOf(member, longest) / whole;
      found.set(key, { ...before, [end]: share });
    }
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
