import type { GraphNode } from "./types.ts";

// Without case and the accents of the Latin, Greek and Cyrillic scripts; other scripts' marks are letters of their own.
// In capitals, for the Greek sigma has two small forms
const fold = (text: string | null | undefined): string =>
  (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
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
export interface Found {
  /** The application's own nodes, the best first */
  readonly matches: GraphNode[];
  /** How many there are, also beyond the limit */
  readonly total: number;
}

/**
 * The nodes whose label or id contains the query, whatever its case and accents. A label that starts with it comes
 * first, then one with a word that does, then one that contains it, then the ids; else they keep the data's order.
 */
export function findNodes(
  nodes: readonly GraphNode[],
  query: string,
  limit = 10,
): Found {
  const wanted = fold(query);
  if (wanted === "") return { matches: [], total: 0 };
  const ranks: GraphNode[][] = [[], [], [], []];
  for (const node of nodes) {
    const rank = rankOf(node, wanted);
    if (rank !== undefined) ranks[rank].push(node);
  }
  const all = ranks.flat();
  return { matches: all.slice(0, limit), total: all.length };
}
