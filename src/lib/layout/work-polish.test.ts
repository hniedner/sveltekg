// What it takes to find a node its place in a force graph: what hangs on it, not all that there is.
import { expect, test } from "vitest";
import type { Place } from "./place.ts";
import { Polish } from "./polish.ts";
import { dice } from "./links.ts";

// A node with one edge among a row of others that are joined in pairs: how often the places of the nodes are read while
// it finds its own
function readsAmong(edges: number): number {
  const at: Place[] = Array.from({ length: 2 * edges }, (_, i) => ({
    x: 100 * i,
    y: 100 * (i % 2),
  }));
  let reads = 0;
  const watched = new Proxy(at, {
    get(target, key, receiver) {
      if (typeof key === "string" && /^\d+$/.test(key)) reads += 1;
      return Reflect.get(target, key, receiver) as unknown;
    },
  });
  const pairs = Array.from(
    { length: edges },
    (_, i) => [2 * i, 2 * i + 1] as const,
  );
  const names = at.map(() => 0);
  const polish = new Polish(
    { at: watched, radius: 10, names, edges: pairs, long: 120 },
    dice(1),
  );
  reads = 0;
  polish.improve(0, 0);
  return reads;
}

test("four times as many edges elsewhere make the place of a node with one edge about four times the work, not sixteen", () => {
  expect(readsAmong(120) / readsAmong(30)).toBeLessThan(8);
});
