import { usableData } from "./data.js";
import type { GraphNode } from "./types.ts";

const READ = 1000;

// To put a character's accents in order takes the square of their number, and data may hold any number of them. Unicode
// has no text with more than thirty in its safe form (UAX 15)
const MARKS = /(\p{M}{30})\p{M}+/gu;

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
const fold = (text: string | null | undefined): string =>
  String(text ?? "")
    .slice(0, READ)
    .replace(MARKS, "$1")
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

// The lower, the better; undefined is no match
function rankOf({ label, id }: GraphNode, query: string): number | undefined {
  const text = fold(label);
  if (text.startsWith(query)) return 0;
  if (startsWord(text, query)) return 1;
  if (text.includes(query)) return 2;
  return fold(id).includes(query) ? 3 : undefined;
}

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
  const ranks: Node[][] = [[], [], [], []];
  // Those that a graph of them draws
  for (const node of usableData(nodes, []).nodes as readonly Node[]) {
    const rank = rankOf(node, wanted);
    if (rank !== undefined) ranks[rank].push(node);
  }
  const all = ranks.flat();
  return { matches: all.slice(0, Math.max(0, limit)), total: all.length };
}
