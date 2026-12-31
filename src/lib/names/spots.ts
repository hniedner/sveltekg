// Where a name can stand beside its node, and how it is broken into lines.
import type { NameRoom } from "../layout/drawn.ts";

/** The sides of a node, y upwards */
export type Side =
  | "right"
  | "left"
  | "below"
  | "above"
  | "right down"
  | "right up"
  | "left down"
  | "left up"
  | "above right"
  | "above left"
  | "below right"
  | "below left";

// The sides of a node where a name may stand, the best first
export const SIDES: readonly Side[] = [
  "right",
  "left",
  "below",
  "above",
  "right down",
  "right up",
  "left down",
  "left up",
];

/** Measures a text in pixels */
export interface Text {
  readonly width: (text: string) => number;
  /** Of a line */
  readonly height: number;
  /** As much of a text as fits into a width, with an ellipsis */
  readonly cut: (text: string, most: number) => string;
  /** The widest line there may be: less in a narrow view */
  readonly most: number;
}

export interface Block {
  readonly lines: readonly string[];
  readonly w: number;
  readonly h: number;
}

/**
 * A name beside its node: its middle is `x0` and `y0` pixels from the node's, y upwards, and as much of `x1` and `y1`
 * further as the node has of its size
 */
export interface Spot extends Block {
  readonly side: Side;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Between a node and its name, in pixels */
export const GAP = 4;
// A name on two lines is hardly wider than this
const WRAPPED = 150;
// One that is no wider than this stays on one: broken it would hardly take less room
const SHORT = 80;
// So much wider than one line two may be, rather than that a name is cut
const WIDER = 1.2;

/** Lines as they are written one under the other */
export const blockOf = (lines: readonly string[], text: Text): Block => ({
  lines,
  w: Math.max(...lines.map(text.width)),
  h: lines.length * text.height,
});

// Where a name may be broken: after a space or a slash
const WORDS = /[^\s/]*[/\s]+|[^\s/]+$/g;

/** The parts of a name between which it may be broken */
export const wordsOf = (label: string): readonly string[] =>
  label.match(WORDS) ?? [];

const joined = (words: readonly string[]) => words.join("").trim();

/** Where lines end, and how wide the widest of them is */
interface Ends {
  readonly at: readonly number[];
  readonly wide: number;
}

/**
 * The words from one on in so many lines as even as may be. `sums`: how wide all words before each are, and then all.
 * `known`: what was found before, as a text of many short words is asked for the same again and again
 */
export function endsOf(
  sums: readonly number[],
  from: number,
  count: number,
  known = new Map<number, Ends>(),
): Ends {
  // There are fewer lines than ten
  const key = 10 * from + count;
  const found = known.get(key) ?? findEnds(sums, from, count, known);
  known.set(key, found);
  return found;
}

function findEnds(
  sums: readonly number[],
  from: number,
  count: number,
  known: Map<number, Ends>,
): Ends {
  const wideTo = (to: number) => sums[to] - sums[from];
  const end = sums.length - 1;
  if (count === 1) return { at: [end], wide: wideTo(end) };
  const rest = (to: number) => endsOf(sums, to, count - 1, known);
  // With each word more the first line only gets wider, and the rest less wide: the best is where one passes the other
  const last = end - count + 1;
  const passes = firstOf(from + 1, last, (to) => wideTo(to) >= rest(to).wide);
  const before = passes - 1 > from ? rest(passes - 1).wide : Infinity;
  const isWider = before <= wideTo(passes);
  // Of several that are as good the shortest first line
  const to = isWider
    ? firstOf(from + 1, passes, (to) => rest(to).wide <= before)
    : passes;
  return {
    at: [to, ...rest(to).at],
    wide: Math.max(wideTo(to), rest(to).wide),
  };
}

// The first number of these of which something holds that holds of all after it too; the last where it holds of none
function firstOf(
  from: number,
  last: number,
  holds: (it: number) => boolean,
): number {
  let [low, high] = [from, Math.max(from, last)];
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (holds(middle)) high = middle;
    else low = middle + 1;
  }
  return low;
}

// Nothing where there are fewer words than lines
function evenly(
  words: readonly string[],
  count: number,
  { width }: Pick<Text, "width">,
): string[] | undefined {
  if (words.length < count) return undefined;
  // Word by word: a graph has far fewer words than names, and measuring takes long
  const sums = [0];
  words.forEach((word, i) => sums.push(sums[i] + width(word)));
  const { at } = endsOf(sums, 0, count);
  return at.map((to, i) => joined(words.slice(at[i - 1] ?? 0, to)));
}

// Too long for so many lines: each is as full as may be and the last is cut
function cutLines(
  words: readonly string[],
  text: Text,
  count: number,
): string[] {
  const first = (to: number) => joined(words.slice(0, to));
  const fits = words.findIndex((_, i) => text.width(first(i + 1)) > text.most);
  if (count === 1 || fits < 1) return [text.cut(joined(words), text.most)];
  return [first(fits), ...cutLines(words.slice(fits), text, count - 1)];
}

// How wide two lines may be, rather than one that is so wide
const mostOf = (wide: number, { most }: Text): number =>
  wide <= most ? Math.min(most, Math.max(WRAPPED, wide * 0.8)) : WIDER * most;

// On two lines, unless they are wider than two may be
function onTwo(label: string, wide: number, text: Text): Block | undefined {
  const lines = wide > SHORT ? foldOf(label, text, 2) : undefined;
  const block = lines && blockOf(lines, text);
  return block && block.w <= mostOf(wide, text) ? block : undefined;
}

/** A text on so many lines as even as may be, broken between its `words`; undefined where it has fewer */
export const brokenAt = (
  words: RegExp,
  text: string,
  count: number,
  width: (text: string) => number,
) => evenly(text.match(words) ?? [], count, { width });

/** The same of a name */
export const foldOf = (
  label: string,
  { width }: Pick<Text, "width">,
  count: number,
) => brokenAt(WORDS, label, count, width);

/** The same of one name at many places: the lines of each count are looked for once */
export function foldsOf(
  label: string,
  text: Text,
): (count: number) => Block | undefined {
  const known = new Map<number, Block | undefined>();
  return (count) => {
    if (known.has(count)) return known.get(count);
    const lines = foldOf(label, text, count);
    const block = lines && blockOf(lines, text);
    known.set(count, block);
    return block;
  };
}

/** The one way to write a name where a layout has left room for it: cut only where that is too narrow */
export function blockIn(
  label: string,
  { lines, width }: NameRoom,
  text: Text,
): Block {
  // What was measured before comes back with other last digits
  const most = width + 0.5;
  const folded = [1, 2, 3]
    .slice(0, lines)
    .map((count) => foldOf(label, text, count))
    .find((all) => all?.every((line) => text.width(line) <= most));
  const words = wordsOf(label);
  return blockOf(folded ?? cutLines(words, { ...text, most }, lines), text);
}

/** All of a name that is singled out, on as many lines as it needs */
export function wholeOf(label: string, text: Text): Block {
  const lines: string[] = [""];
  for (const word of wordsOf(label)) {
    const longer = `${lines[lines.length - 1]}${word}`;
    if (text.width(longer.trim()) <= text.most)
      lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  const written = lines
    .map((line) => line.trim())
    .filter((line) => line !== "");
  return blockOf(written, text);
}

const bare = (text: string) => text.replace(/\s+/g, "");

/** What of a name is read, without the sign that it is cut */
export const saidBy = (lines: readonly string[]): string =>
  bare(lines.join("")).replace(/…$/, "");

/** Whether these lines are not all of a name; no lines are not */
export const isCut = (label: string, lines: readonly string[]): boolean =>
  (lines.length === 0 || lines[lines.length - 1].endsWith("…")) &&
  bare(lines.join("")) !== bare(label);

// Wider than a line may be by so much, a name is still read as one
const LONG_LINE = 2;

// On one line, on two, or cut where it is too long for both
function fitting(label: string, wide: number, text: Text): Block[] {
  const two = onTwo(label, wide, text);
  const all = [...(wide <= text.most ? [blockOf([label], text)] : [])];
  if (two) all.push(two);
  if (all.length > 0) return all;
  return [blockOf(cutLines(wordsOf(label), text, 2), text)];
}

/**
 * The ways to write a name, the best first. `onOne`: a name that is too long for one line and is offered on two is, after
 * that, offered on one all the same, for where it has no room on several
 */
export function blocksOf(label: string, text: Text, onOne?: boolean): Block[] {
  const wide = text.width(label);
  const all = fitting(label, wide, text);
  const isLong = wide > text.most && wide <= LONG_LINE * text.most;
  return onOne && isLong ? [...all, blockOf([label], text)] : all;
}

// From the middle of a node with this radius to that of the name: right and up are positive
const OFF: Record<
  Side,
  (size: number, w: number, h: number) => [number, number]
> = {
  right: (size, w) => [size + GAP + w, 0],
  left: (size, w) => [-size - GAP - w, 0],
  below: (size, _, h) => [0, -size - GAP / 2 - h],
  above: (size, _, h) => [0, size + GAP / 2 + h],
  "above right": (size, w, h) => [w / 4, size + GAP / 2 + h],
  "above left": (size, w, h) => [-w / 4, size + GAP / 2 + h],
  "below right": (size, w, h) => [w / 4, -size - GAP / 2 - h],
  "below left": (size, w, h) => [-w / 4, -size - GAP / 2 - h],
  "right down": (size, w, h) => corner(size, w, -h),
  "right up": (size, w, h) => corner(size, w, h),
  "left down": (size, w, h) => corner(size, -w, -h),
  "left up": (size, w, h) => corner(size, -w, h),
};
const corner = (size: number, w: number, h: number): [number, number] => [
  w + Math.sign(w) * (0.75 * size + GAP / 2),
  h + Math.sign(h) * 0.6 * size,
];

// Past the head of an arrow a name keeps so far from it, in pixels: small ones are drawn longer than nodes grow
const PAST = 4.5;

/** A block at a side of a node; `beyond`: past the heads of arrows, which are so many pixels long */
export function spotAt(
  side: Side,
  block: Block,
  size: number,
  beyond = 0,
): Spot {
  const at = (far: number) => OFF[side](far, block.w / 2, block.h / 2);
  const [[x, y], [x0, y0], [x1, y1]] = [
    0,
    beyond > 0 ? PAST : 0,
    size + beyond,
  ].map(at);
  return { ...block, side, x0, y0, x1: x1 - x, y1: y1 - y };
}

/** From the node's middle to the name's, where the node has this share of its size */
export const offOf = (
  { x0, y0, x1, y1 }: Omit<Spot, keyof Block | "side">,
  share: number,
): { readonly dx: number; readonly dy: number } => ({
  dx: x0 + share * x1,
  dy: y0 + share * y1,
});

const isAside = (side: Side) => !/^(above|below)/.test(side);

/** All the places of a name, by its sides in their order. Over and under a node it is rather on two lines */
export function spotsOf(
  blocks: readonly Block[],
  size: number,
  sides: readonly Side[],
): Spot[] {
  const high = [...blocks].reverse();
  return sides.flatMap((side) =>
    (isAside(side) ? blocks : high).map((block) => spotAt(side, block, size)),
  );
}
