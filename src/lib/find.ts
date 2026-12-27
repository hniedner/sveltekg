import { givenOf, usableData } from "./data.js";
import { fewMarks } from "./label-text.js";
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

const LETTER = /[\p{L}\p{N}]/u;

// Whether a word of the text starts with the query
function startsWord(text: string, query: string): boolean {
  let at = text.indexOf(query);
  while (at > 0 && LETTER.test(text[at - 1])) at = text.indexOf(query, at + 1);
  return at >= 0;
}

/** How well a folded text matches: the lower, the better, and undefined for not at all */
export function rankIn(text: string, query: string): number | undefined {
  if (text.startsWith(query)) return 0;
  if (startsWord(text, query)) return 1;
  return text.includes(query) ? 2 : undefined;
}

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
): GraphNode[] =>
  ranked(
    nodes,
    ({ label, id }) =>
      rankIn(fold(label), wanted) ??
      (fold(givenOf(id)).includes(wanted) ? 3 : undefined),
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
  const all = nodesFor(usableData(nodes, []).nodes, wanted);
  const matches = all.slice(0, Math.max(0, limit));
  return { matches: matches.map((node) => own<Node>(node)), total: all.length };
}
