// The order in which the nodes come before edges that cross are looked at.
import type { Net } from "./net.ts";
import { walk } from "./parts.js";

// A node that did not stand anywhere goes with one it is joined with
function joined(
  { up, down }: Net,
  stood: readonly (number | undefined)[],
): number[] {
  const all = [...stood];
  const queue = [...all.keys()].filter((at) => all[at] !== undefined);
  // Grows while it is walked
  for (const at of queue)
    for (const next of [...down[at], ...up[at]]) {
      if (all[next] === undefined) queue.push(next);
      all[next] ??= all[at];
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
