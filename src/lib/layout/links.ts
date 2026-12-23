import type { GraphData } from "../data.ts";

/** A pair of nodes as one number, whichever comes first */
export const pairOf = (a: number, b: number, count: number): number =>
  Math.min(a, b) * count + Math.max(a, b);

/** The edges by their nodes' places in the data: one between the same two, and no loop */
export function edgesOf({ nodes, edges }: GraphData): [number, number][] {
  const index = new Map(nodes.map(({ id }, i) => [id, i]));
  const found = new Map<number, [number, number]>();
  for (const { source, target } of edges) {
    const [a, b] = [index.get(source)!, index.get(target)!];
    if (a !== b) found.set(pairOf(a, b, nodes.length), [a, b]);
  }
  return [...found.values()];
}

/** Numbers from 0 to below 1, the same each time (mulberry32) */
export function dice(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at + 0x6d2b79f5) | 0;
    let t = Math.imul(at ^ (at >>> 15), 1 | at);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
