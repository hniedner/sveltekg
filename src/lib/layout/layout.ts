// Where the nodes stand, by layout. No module here knows the drawing library or needs a browser.
import type { GraphData } from "../data.ts";
import type { GraphLayout, LayoutOptions } from "../types.ts";
import { force } from "./force.js";
import { hierarchy } from "./hierarchy.js";
import { inRows, type Places } from "./place.js";
import { concentric, radial } from "./rings.js";

/** A layout of its own, which `auto` is not */
export type LayoutName = Exclude<GraphLayout, "auto">;

function grid({ nodes }: GraphData): Places {
  const places = inRows(nodes.length, { x: 0, y: 0 }, 80);
  return new Map(nodes.map(({ id }, index) => [id, places[index]]));
}

const LAYOUTS: Record<
  LayoutName,
  (data: GraphData, options: LayoutOptions) => Places
> = { force, hierarchy, radial, concentric, grid };

/** The layout that `name` stands for with this data */
export function resolve(
  { edges }: GraphData,
  name: GraphLayout,
  { hierarchyTypes = [] }: LayoutOptions,
): LayoutName {
  if (name !== "auto") return name;
  const types = new Set(hierarchyTypes);
  return edges.some(({ type }) => type !== undefined && types.has(type))
    ? "hierarchy"
    : "force";
}

/** A finite place of its own for every node; the same for the same data and options */
export function layOut(
  data: GraphData,
  name: GraphLayout,
  options: LayoutOptions,
): Places {
  return LAYOUTS[resolve(data, name, options)](data, options);
}
