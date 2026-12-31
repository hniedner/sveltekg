// Whether names are to be chosen by the very same as before: then they stay as they are.
import type { Graph } from "./named.ts";
import type { Work } from "./parts.ts";
import { wordsOf, type Text } from "./spots.js";

/** All that names are chosen by */
export interface By {
  readonly graph: Graph;
  /** How wide the names are in the font: the words of each, which are measured for its lines anyway */
  readonly widths: readonly number[];
  /** What else there is, of which there is little: the zooms, the view and what lies over it */
  readonly rest: readonly unknown[];
}

// A place or a zoom that is told again may have other last digits
const CLOSE = 1e-9;
const isNear = (a: number, b: unknown): boolean =>
  a === b ||
  (typeof b === "number" &&
    Math.abs(a - b) <= CLOSE * Math.max(Math.abs(a), Math.abs(b)));

// Where a name stood before does not count
const fieldsOf = (it: object) =>
  Object.entries(it).filter(([field]) => field !== "kept");

function haveAlike(a: object, b: object): boolean {
  const [mine, others] = [fieldsOf(a), new Map(fieldsOf(b))];
  return (
    mine.length === others.size &&
    mine.every(([field, value]) => isAlike(value, others.get(field)))
  );
}

function isAlike(a: unknown, b: unknown): boolean {
  if (typeof a === "number") return isNear(a, b);
  return a instanceof Object && b instanceof Object ? haveAlike(a, b) : a === b;
}

function* areAlike(
  now: readonly unknown[],
  before: readonly unknown[],
): Work<boolean> {
  for (const [i, one] of now.entries()) {
    yield;
    if (!isAlike(one, before[i])) return false;
  }
  return true;
}

const widthOf = (label: string, { width }: Text) =>
  wordsOf(label).reduce((sum, word) => sum + width(word), 0);

/** To be asked for once the names are chosen, as most of it is known by then */
export function* widthsOf({ names }: Graph, text: Text): Work<number[]> {
  const widths: number[] = [];
  for (const { label } of names) {
    yield;
    widths.push(widthOf(label, text));
  }
  return widths;
}

function* areAsWide(
  { names }: Graph,
  text: Text,
  before: readonly number[],
): Work<boolean> {
  for (const [i, { label }] of names.entries()) {
    yield;
    if (widthOf(label, text) !== before[i]) return false;
  }
  return true;
}

const listsOf = ({ names, ways, marks, covers = [] }: Graph) => [
  names,
  ways,
  marks,
  covers,
];

/** One by one, up to the first that is another: what is quickly told first, and the widths last */
export function* isSame(
  graph: Graph,
  rest: readonly unknown[],
  text: Text,
  before: By | undefined,
): Work<boolean> {
  if (!before) return false;
  const others = [before.rest, ...listsOf(before.graph)];
  const pairs = [rest, ...listsOf(graph)].map(
    (list, i) => [list, others[i]] as const,
  );
  if (pairs.some(([a, b]) => a.length !== b.length)) return false;
  for (const [now, then] of pairs)
    if (!(yield* areAlike(now, then))) return false;
  return yield* areAsWide(graph, text, before.widths);
}
