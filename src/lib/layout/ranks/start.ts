// The order in which the nodes come before edges that cross are looked at.
import type { Net } from "./net.ts";
import { walk } from "./parts.js";

// A node that did not stand anywhere goes with one it is joined with: behind the one before it in the data, or else before
// the first of those that stood there, so that what a reader opens comes in the order of the data
function joined(
  { up, down }: Net,
  stood: readonly (number | undefined)[],
): number[] {
  const all = [...stood];
  const queue = [...all.keys()].filter((at) => all[at] !== undefined);
  const take = (beside: readonly number[], at: number) => {
    let last = all[beside.find((next) => all[next] !== undefined) ?? at];
    for (const next of beside) {
      if (all[next] === undefined) queue.push(next);
      last = all[next] ??= last;
    }
  };
  // Grows while it is walked
  for (const at of queue) {
    take(down[at], at);
    take(up[at], at);
  }
  return all.map((aside) => aside ?? Infinity);
}

/** By node, its number in the order: as they `stood` aside, and of the data where they did not */
export function startOf(
  net: Net,
  stood: readonly (number | undefined)[],
): number[] {
  const { up, down } = net;
  const roots = [...up.keys()].filter((at) => up[at].length === 0);
  const walked = walk(roots, (at) => down[at]);
  const aside = joined(net, stood);
  // Sorting is stable. Nothing is left of the difference of two that are nowhere
  const start = up.map(() => 0);
  walked
    .sort((a, b) => aside[a] - aside[b] || 0)
    .forEach((at, number) => {
      start[at] = number;
    });
  return start;
}
