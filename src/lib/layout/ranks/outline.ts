// Ranks folded into one column, for a view in which two columns of names do not fit beside each other: every node in a
// row of its own below its parent and a step aside, in the order and with the gaps that it has in ranks. The line to a
// second parent runs round all of that, so that nothing is under it.
import { RADIUS } from "../seen.js";
import { roomIn } from "./fit.js";
import { BESIDE, endsOf, PAUSE, rowOf, STRAIGHT, type Put } from "./form.js";
import { nameOf, type Choice, type Names } from "./names.js";
import type { Net } from "./net.ts";
import { groupsOf, walk } from "./parts.js";
import { clearest, namedIn, seenAt, sized, type Sized } from "./tries.js";

/** From the line of a parent to its children */
const STEP = 26;

// Drawn so much smaller aside, the steps still tell who stands under whom
const STEPS = 0.35;

/** By node, the one that it stands under */
export type Parents = ReadonlyMap<number, number>;

export interface Outline extends Sized {
  readonly puts: readonly Put[];
  /** The lines to second parents beside each other, the nearest first: each by its two nodes, the later rank first */
  readonly lanes: readonly (readonly string[])[];
}

// On one line: a second would take the row of another name
const CHOICES = [320, 260, 200, 130].map((widest): Choice => ({
  widest,
  leaves: 1,
  inner: 1,
  most: Infinity,
}));

/** Whether the names of two ranks do not fit beside each other */
export function isNarrow(
  { rank }: Net,
  names: Names,
  { widest }: Pick<Choice, "widest">,
): boolean {
  const wide: number[] = [];
  rank.forEach((at, node) => {
    const width = Math.min(widest, names.wide(node, 1));
    wide[at] = Math.max(wide[at] ?? 0, width);
  });
  const between = 2 * (RADIUS + BESIDE) + STRAIGHT;
  const free = roomIn(names.seen).width - between;
  return wide.some((one, at) => one + (wide[at + 1] ?? -Infinity) > free);
}

/** Each node after its parent, those under one in this order */
function rowsOf(
  { held, down }: Net,
  order: readonly number[],
  parents: Parents,
) {
  const under = groupsOf(order, (node) => parents.get(node));
  const isOther = (a: number, b: number) =>
    parents.get(a) === parents.get(b) &&
    held[a] !== held[b] &&
    down[a].length + down[b].length === 0;
  const depths = new Map<number | undefined, number>([[undefined, -1]]);
  const all = walk(under.get(undefined)!, (at) => under.get(at) ?? []);
  return all.map((node, i) => {
    const depth = depths.get(parents.get(node))! + 1;
    depths.set(node, depth);
    // Before a leaf whose relation is another than the one of the leaf over it
    const pause = i > 0 && isOther(all[i - 1], node) ? PAUSE : 0;
    return { node, depth, pause };
  });
}

export const pairOf = (under: number, over: number) => `${under} ${over}`;

/** A line beside rows, from the upper of its two to the lower */
export interface Span {
  readonly key: string;
  readonly from: number;
  readonly to: number;
}

// Beyond so many lanes nobody follows a line, and to look for a free one for each takes the square of the lines
const MOST = 500;

/**
 * Lines that have a part of the way in common are beside each other, a shorter one nearer: by lane, their keys. Those for
 * which so many lanes are not enough lie over each other in the outermost
 */
export function lanesFor(spans: readonly Span[]): string[][] {
  const lanes: Span[][] = [];
  const long = ({ from, to }: Span) => to - from;
  for (const span of [...spans].sort((a, b) => long(a) - long(b))) {
    const isFree = (lane: readonly Span[]) =>
      lane.every(({ from, to }) => to < span.from || from > span.to);
    const free = lanes.length < MOST ? lanes.find(isFree) : lanes[MOST - 1];
    if (free) free.push(span);
    else lanes.push([span]);
  }
  return lanes.map((lane) => lane.map(({ key }) => key));
}

function lanesOf(
  { up, beside }: Net,
  rows: ReturnType<typeof rowsOf>,
  parents: Parents,
) {
  const at = new Map(rows.map(({ node }, i) => [node, i]));
  return lanesFor(
    rows.flatMap(({ node }, i) => {
      const second = up[node].filter((over) => over !== parents.get(node));
      return [...second, ...new Set(beside[node])].map((over) => {
        const [from, to] = endsOf([i, at.get(over)!]);
        return { key: pairOf(node, over), from, to };
      });
    }),
  );
}

/** With the names as wide as shows most of them */
export function outlineOf(
  names: Names & { readonly net: Net },
  order: readonly number[],
  parents: Parents,
): Outline {
  const { net, seen } = names;
  const rows = rowsOf(net, order, parents);
  const lanes = lanesOf(net, rows, parents);
  return clearest(
    CHOICES.map((choice) => {
      let along = RADIUS;
      const puts = rows.map(({ node, depth, pause }, i): Put => {
        along += pause + (i > 0 ? rowOf(seen) : 0);
        const name = nameOf(names, choice, node, 1, "after");
        return { ...name, along, aside: depth * STEP };
      });
      const size = sized(puts, names, false, { isColumn: true });
      const room = size.along * Math.min(1, size.aside / STEPS);
      const named = () => namedIn(puts, seenAt(room));
      return { ...size, puts, lanes, named };
    }),
  );
}
