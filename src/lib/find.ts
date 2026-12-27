import { givenOf, usableData } from "./data.js";
import { fewMarks, looksOf } from "./label-text.js";
import { own } from "./own.js";
import type { GraphNode } from "./types.ts";

const READ = 1000;

// A stroke is no accent that a character could be taken apart into
const STROKED: Readonly<Record<string, string>> = {
  Ł: "L",
  Ø: "O",
  Đ: "D",
  Ħ: "H",
  Ŧ: "T",
};

// Without case and the accents of the Latin, Greek and Cyrillic scripts; other scripts' marks are letters of their own.
// In capitals, for the Greek sigma has two small forms; by way of small letters, for the sharp s has two capital ones
export const fold = (text: string | null | undefined): string =>
  fewMarks(String(text ?? "").slice(0, READ))
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .toUpperCase()
    .replace(/[ŁØĐĦŦ]/g, (letter) => STROKED[letter])
    .replace(/\s+/g, " ")
    .trim();

const LETTER = /[\p{L}\p{N}\u0300-\u036f]/u;
const ACCENT = /[\u0300-\u036f]/;

// The next place of the query: not where an accent follows, which makes another letter of its last one
function placeIn(text: string, query: string, from = 0): number {
  const at = text.indexOf(query, from);
  return at >= 0 && ACCENT.test(text.charAt(at + query.length))
    ? placeIn(text, query, at + 1)
    : at;
}

export const isIn = (text: string, query: string): boolean =>
  placeIn(text, query) >= 0;

// Whether a word of the text starts with the query
function startsWord(text: string, query: string): boolean {
  let at = placeIn(text, query);
  while (at > 0 && LETTER.test(text[at - 1])) at = placeIn(text, query, at + 1);
  return at >= 0;
}

/** How well a folded text matches: the lower, the better, and undefined for not at all */
export function rankIn(text: string, query: string): number | undefined {
  const at = placeIn(text, query);
  if (at <= 0) return at === 0 ? 0 : undefined;
  return startsWord(text, query) ? 1 : 2;
}

/** The switches of a search, both off as a rule */
export interface Switches {
  /** The whole text is the query */
  readonly isExact: boolean;
  /** Capital and small letters, and accents, are as typed */
  readonly isCased: boolean;
}

/** How texts are compared with a query */
export interface Way {
  readonly isExact: boolean;
  /** What of a text, and of the query, is compared */
  readonly read: typeof fold;
  readonly rank: typeof rankIn;
  /** Whether it has a rank */
  readonly fits: (text: string, query: string) => boolean;
}

const isWhole = (text: string, query: string) => text === query;
const rankWhole: typeof rankIn = (text, query) =>
  isWhole(text, query) ? 0 : undefined;

// As a whole a text is what a reader sees of it, without the characters that show nothing
const readerOf = ({ isExact, isCased }: Switches): typeof fold => {
  if (isCased) return looksOf;
  return isExact ? (text) => fold(looksOf(text)) : fold;
};

export const wayOf = (switches: Switches): Way => {
  const { isExact } = switches;
  return {
    isExact,
    read: readerOf(switches),
    rank: isExact ? rankWhole : rankIn,
    fits: isExact ? isWhole : isIn,
  };
};

const USUAL = wayOf({ isExact: false, isCased: false });

/** Those that have a rank, the best first, else in their order */
export function ranked<Item>(
  items: readonly Item[],
  rankOf: (item: Item) => number | undefined,
): Item[] {
  const ranks: Item[][] = [];
  for (const item of items) {
    const rank = rankOf(item);
    if (rank !== undefined) (ranks[rank] ??= []).push(item);
  }
  return ranks.flat();
}

/** All nodes that match, the best first */
export const nodesFor = (
  nodes: readonly GraphNode[],
  wanted: string,
  { read, rank, fits }: Way,
): GraphNode[] =>
  ranked(
    nodes,
    ({ label, id }) =>
      rank(read(label), wanted) ??
      (fits(read(givenOf(id)), wanted) ? 3 : undefined),
  );

/** What a search has found */
export interface FoundNodes<Node extends GraphNode = GraphNode> {
  /** The application's own nodes, the best first */
  readonly matches: readonly Node[];
  /** How many there are, also beyond the limit */
  readonly total: number;
}

/**
 * The nodes whose label or id contains the query in its first 1,000 characters, whatever the case and accents. A label that starts with it comes
 * first, then one with a word that does, then one that contains it, then the ids; else they keep the data's order.
 */
export function findNodes<Node extends GraphNode>(
  nodes: readonly Node[],
  query: string,
  limit = 10,
): FoundNodes<Node> {
  const wanted = fold(query);
  if (wanted === "") return { matches: [], total: 0 };
  // Those that a graph of them draws
  const all = nodesFor(usableData(nodes, []).nodes, wanted, USUAL);
  const matches = all.slice(0, Math.max(0, limit));
  return { matches: matches.map((node) => own<Node>(node)), total: all.length };
}
