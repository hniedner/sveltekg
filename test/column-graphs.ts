// Graphs round one or a few nodes in the middle, and how the columns of the radial layout read. Synthetic data.
import type { GraphData } from "../src/lib/data.ts";
import { arrange } from "../src/lib/layout/layout.ts";
import type { Places } from "../src/lib/layout/place.ts";
import type { Seen } from "../src/lib/layout/seen.ts";
import type { GraphEdge, LayoutOptions } from "../src/lib/types.ts";

/** A view of each width: the wide one has two columns, the narrow one a single column for long names */
export const [WIDE, NARROW] = [1280, 390];

export const seenAt = (width: number): Seen => ({
  width: (text) => 7 * text.length,
  line: 16,
  view: { width, height: 720 },
});

/** `count` nodes that lead to `under` by edges of a type, `name`0 and on */
export const kind = (
  name: string,
  count: number,
  { type = name, under = "m" } = {},
): GraphEdge[] =>
  Array.from({ length: count }, (_, i) => ({
    source: `${name}${i}`,
    target: under,
    type,
  }));

export const data = (edges: readonly GraphEdge[]): GraphData => ({
  nodes: [
    ...new Set(edges.flatMap(({ source, target }) => [source, target])),
  ].map((id) => ({ id, label: `The long name of ${id}` })),
  edges,
});

/** Only `is_a` ranks: nodes of other types are beside the middle, not below it */
export const RANKS: LayoutOptions = { center: ["m"], hierarchyTypes: ["is_a"] };

export const placesOf = (
  edges: readonly GraphEdge[],
  width = WIDE,
  options = RANKS,
): Places => arrange(data(edges), "radial", options, seenAt(width)).places;

export interface Row {
  readonly id: string;
  readonly y: number;
}

/** The nodes at the left and at the right of the middle, but for those in it, each from the top down */
export function columns(places: Places, but = ["m"]): [Row[], Row[]] {
  const at = (side: number) =>
    [...places]
      .filter(([id, { x }]) => !but.includes(id) && Math.sign(x) === side)
      .map(([id, { y }]) => ({ id, y }))
      .sort((a, b) => b.y - a.y);
  return [at(-1), at(1)];
}

export const idsOf = (rows: readonly Row[]): string[] =>
  rows.map(({ id }) => id);

/** From each node of a column to the next, in rows: the least step is one */
export function steps(column: readonly Row[]): number[] {
  const high = column.slice(1).map(({ y }, i) => column[i].y - y);
  const row = Math.min(...high);
  return high.map((each) => Math.round((each / row) * 10) / 10);
}
