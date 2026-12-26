// Graphs for the tests of one long text that many records share.
import type { GraphData } from "../src/lib/data.ts";
import type { GraphEdge, GraphNode } from "../src/lib/index.ts";

export const MILLION = 1_000_000;
// The longest text that can be an id or a type of a node, or a type or label of an edge
export const LONGEST = 16_383;
export const long = (letter: string, length = MILLION): string =>
  letter.repeat(length);

/** `count` nodes in a ring */
export const ring = (
  count: number,
  node: Partial<GraphNode> = {},
  edge: Partial<GraphEdge> = {},
): GraphData => ({
  nodes: Array.from({ length: count }, (_, i) => ({
    ...{ id: `n${i}`, label: `Node ${i}` },
    ...node,
  })),
  edges: Array.from({ length: count }, (_, i) => ({
    ...{ source: `n${i}`, target: `n${(i + 1) % count}` },
    ...edge,
  })),
});

// What V8 multiplies by has an inverse modulo 2^32, found by Newton's way
function inverse(odd: number): number {
  let found = odd;
  for (let i = 0; i < 5; i += 1)
    found = Math.imul(found, 2 - Math.imul(odd, found));
  return found;
}
const unshift = (mixed: number, by: number): number => {
  let found = mixed;
  for (let at = by; at < 32; at += by) found ^= mixed >>> at;
  return found >>> 0;
};
const [BY_2057, BY_5, BY_32767] = [2057, 5, 32_767].map(inverse);

// The number of which V8 makes this hash: its steps undone, from the last
function hashedTo(hash: number): number {
  let n = unshift(Math.imul(unshift(hash, 16), BY_2057) >>> 0, 4);
  n = unshift(Math.imul(n, BY_5) >>> 0, 12);
  return Math.imul(n + 1, BY_32767) >>> 0;
}

/**
 * Numbers that V8 puts in one place of a `Map` or a `Set`: its hash of a number has no seed, and theirs end in 15 zeros
 */
export function collidingNumbers(count: number): number[] {
  const found: number[] = [];
  for (let i = 0; found.length < count; i += 1) {
    // A hash has 30 bits: the two above them may be any
    const n = hashedTo((((i % 4) << 30) | ((i >> 2) << 15)) >>> 0);
    if (n > 0 && n < 2 ** 31) found.push(n);
  }
  return found;
}
