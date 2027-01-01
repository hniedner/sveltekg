// By what a layout is told from another, and data from the same graph in new objects.
import { edgeKeys, type GraphData } from "../data.js";
import type { GraphLayout, LayoutOptions } from "../types.ts";
import type { LayoutName } from "./layout.ts";
import { centre } from "./rings.js";

/** What was asked for, as far as the active layout reads it */
export function asked(
  name: GraphLayout,
  active: LayoutName,
  { hierarchyTypes, direction = "auto", center }: LayoutOptions,
): string {
  const read = {
    force: [],
    concentric: [],
    grid: [],
    radial: [center, hierarchyTypes],
    hierarchy: [direction, hierarchyTypes],
  }[active];
  return JSON.stringify([name, name === "auto" && hierarchyTypes, read]);
}

/** The layouts that show how the edges lead */
export const RANKED = new Set<LayoutName>(["hierarchy", "radial"]);

/** Whether both have the same nodes and edges, in whatever order they came. The types count where a layout reads them */
export function sameShape(a: GraphData, b: GraphData, typed: boolean): boolean {
  if (a === b) return true;
  // One for both: it numbers the nodes as they come
  const keyOf = edgeKeys(true);
  const shape = ({ nodes, edges }: GraphData) =>
    JSON.stringify([
      nodes.map(({ id }) => id).sort(),
      edges.map((edge) => keyOf(edge, typed ? edge.type : undefined)).sort(),
    ]);
  return shape(a) === shape(b);
}

export const readsTypes = (active: LayoutName) => RANKED.has(active);

// The center that is asked for, or while none of it is in the data the one there was
const centerOf = (
  { nodes }: GraphData,
  wanted: readonly string[] = [],
  last: readonly string[],
) => (nodes.some(({ id }) => wanted.includes(id)) ? wanted : last);

/** The nodes in the middle of the radial layout, where that is active; `last` were there before the graph changed */
export const middle = (
  active: LayoutName,
  data: GraphData,
  wanted: readonly string[] | undefined,
  last: readonly string[] = [],
): readonly string[] =>
  active === "radial" ? centre(data, centerOf(data, wanted, last)) : [];
