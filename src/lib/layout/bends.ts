import type { GraphData } from "../data.ts";
import { Cells } from "../names/cells.js";
import { pairOf } from "./links.js";
import { pointOn, type Line } from "./line.js";
import { boxOf, type Place, type Places } from "./place.js";
import { RADIUS } from "./seen.js";

interface Asked {
  /** Between the middle of a node and a line that passes it */
  readonly clear: number;
  /** How far the middle of the line may be aside, in its lengths, the best first */
  readonly bends: readonly number[];
  /** Those that the line is to have rather, if it passes no foreign node so */
  readonly wish: (a: Place, b: Place) => readonly number[];
}
const USUAL: Asked = {
  clear: 1.45 * RADIUS,
  bends: [0, 0.04, -0.04, 0.08, -0.08, 0.125, -0.125],
  wish: () => [],
};
const PARTS = 10;
// Among more nodes than this lines pass dots, which bends do not make clearer
const MOST = 600;

type Pair = readonly [number, number];

function isClose({ x, y }: Place, a: Place, b: Place, clear: number): boolean {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const along = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const share = Math.max(0, Math.min(1, along));
  return (x - a.x - share * dx) ** 2 + (y - a.y - share * dy) ** 2 < clear ** 2;
}

const lineOf = (a: Place, b: Place, bend: number): Place[] =>
  Array.from({ length: PARTS + 1 }, (_, i) =>
    pointOn({ bend }, a, b, i / PARTS),
  );

/** The nodes that a short line comes too close to */
type Near = (a: Place, b: Place) => number[];

function nearIn(at: readonly Place[], places: Places, clear: number): Near {
  const cells = new Cells(boxOf(places), at.length);
  at.forEach(({ x, y }, node) => cells.add(x, y, node));
  const span = (a: number, b: number) =>
    [Math.min(a, b) - clear, Math.max(a, b) + clear] as const;
  return (a, b) => {
    const found: number[] = [];
    const box = { x: span(a.x, b.x), y: span(a.y, b.y) };
    cells.around(
      a,
      box,
      () => Infinity,
      (node) => {
        if (isClose(at[node], a, b, clear)) found.push(node);
        return false;
      },
    );
    return found;
  };
}

// The wished or the first bend that passes no foreign node, or else the one that passes the fewest
function bendFor(
  near: Near,
  at: readonly Place[],
  [a, b]: Pair,
  { bends, wish }: Asked,
): number {
  const passed = (bend: number) => {
    const line = bend === 0 ? [at[a], at[b]] : lineOf(at[a], at[b], bend);
    const parts = line.slice(1).map((end, i) => near(line[i], end));
    return new Set(parts.flat().filter((node) => node !== a && node !== b))
      .size;
  };
  const wished = wish(at[a], at[b]).find((bend) => passed(bend) === 0);
  if (wished !== undefined) return wished;
  let [best, least] = [bends[0], Infinity];
  for (const bend of bends) {
    if (least === 0) break;
    const count = passed(bend);
    if (count < least) [best, least] = [bend, count];
  }
  return best;
}

/** The edges that are to be bent, by their place in the data, and how much. Of several between two nodes the first */
export function bendsOf(
  { nodes, edges }: GraphData,
  places: Places,
  asked: Partial<Asked> = {},
): Map<number, number> {
  if (nodes.length > MOST) return new Map();
  const index = new Map(nodes.map(({ id }, i) => [id, i]));
  const at = nodes.map(({ id }) => places.get(id)!);
  const all = { ...USUAL, ...asked };
  const near = nearIn(at, places, all.clear);
  const seen = new Set<number>();
  const bends = new Map<number, number>();
  edges.forEach(({ source, target }, edge) => {
    const pair: Pair = [index.get(source)!, index.get(target)!];
    const key = pairOf(...pair, nodes.length);
    if (seen.has(key)) return;
    seen.add(key);
    const bend = bendFor(near, at, pair, all);
    if (bend !== 0) bends.set(edge, bend);
  });
  return bends;
}

/** Every edge straight, or bent round the nodes in its way; by their order in the data */
export function bent(data: GraphData, places: Places): Line[] {
  const bends = bendsOf(data, places);
  return data.edges.map((_, edge) => ({ bend: bends.get(edge) ?? 0 }));
}
