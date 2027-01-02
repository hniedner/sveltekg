// A graph with boxes in one column, for a view in which two ranks do not fit beside each other: every node in a row of
// its own below its parent and a step further in. Its line leaves a parent at the left, runs down beside all that is
// under it, and turns into each child at the left: behind none of them.
import type { Put } from "./form.js";
import { APART, inBox, NEAR, withName } from "./boxed.js";
import type { Names } from "./names.ts";
import type { Net } from "./net.ts";
import { lanesOf, pairOf, rowsOf, type Parents } from "./outline.js";
import { RADIUS, type Seen } from "../seen.js";
import { roomIn } from "./fit.js";

// From a parent's left side to that of its children, and to the line beside them: the head of an arrow is there where
// that leads to the parent
const [STEP, BESIDE] = [30, 16];
// Further out the lines to second parents, one beside the other, and all of them within the free edge of the view
const [LANE, LANES] = [6, 12];
// A name beside a dot
const [LEAST, WIDEST] = [70, 320];

function cellIn(names: Names, node: number, left: number, seen: Seen) {
  const box = names.boxes?.[node];
  if (box) return { cell: inBox(node, box), at: left + box.w / 2 };
  const free = roomIn(seen).width - left - 2 * RADIUS;
  const widest = Math.max(LEAST, Math.min(WIDEST, free));
  const choice = { most: Infinity, leaves: 1, inner: 1, widest } as const;
  return { cell: withName(names, choice, node, "after"), at: left + RADIUS };
}

export function boxedRows(
  names: Names & { readonly net: Net },
  order: readonly number[],
  parents: Parents,
) {
  const { net, seen } = names;
  const rows = rowsOf(net, order, parents);
  const round = new Map<string, number>();
  let along = 0;
  let low = 0;
  const puts = rows.map(({ node, depth }, i): Put => {
    const left = depth * STEP;
    const { cell, at } = cellIn(names, node, left, seen);
    const { high } = cell;
    // After the last one of those under another
    const isBack = i > 0 && depth < rows[i - 1].depth;
    const between = isBack ? APART : NEAR;
    along = i === 0 ? high[0] : low + between + high[0];
    low = along + high[1];
    const parent = parents.get(node);
    if (parent !== undefined)
      round.set(pairOf(node, parent), left - STEP - BESIDE);
    return { ...cell, along, aside: at };
  });
  const lanes = lanesOf(net, rows, parents);
  const lane = Math.min(LANE, LANES / Math.max(1, lanes.length));
  lanes.forEach((pairs, i) =>
    pairs.forEach((pair) => round.set(pair, -BESIDE - (i + 1) * lane)),
  );
  return { puts, round, along: low };
}
