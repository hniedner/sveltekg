// Where the nodes stand, by layout. No module here knows the drawing library or needs a browser.
import type { GraphData } from "../data.ts";
import type { GraphLayout, LayoutOptions, ResolvedLayout } from "../types.ts";
import { resolve } from "./auto.js";
import type { Drawn } from "./drawn.ts";
import type { DrawnHierarchy } from "./hierarchy.ts";
import { loaded } from "./loaded.js";
import { inRows, type Places } from "./place.js";
import type { Before } from "./radial.ts";
import { concentric } from "./rings.js";
import type { Seen } from "./seen.ts";

export type LayoutName = ResolvedLayout;
export { resolve };

function grid({ nodes }: GraphData): Places {
  const places = inRows(nodes.length, { x: 0, y: 0 }, 80);
  return new Map(nodes.map(({ id }, index) => [id, places[index]]));
}

/** The places, and where a layout says it how the edges between them are drawn */
export type Arranged = Pick<Drawn, "places"> &
  Partial<Drawn> &
  Partial<Pick<DrawnHierarchy, "direction">>;

type Draws = (
  data: GraphData,
  options: LayoutOptions,
  seen?: Seen,
  before?: Before,
) => Arranged;

const LAYOUTS: Record<LayoutName, Draws> = {
  hierarchy: (data, options, seen, before) =>
    loaded("hierarchy").drawHierarchy(data, options, seen, before?.places),
  radial: (...asks) => loaded("radial").drawRadial(...asks),
  force: (data, _, seen) => ({ places: loaded("force").force(data, seen) }),
  concentric: (data) => ({ places: concentric(data) }),
  grid: (data) => ({ places: grid(data) }),
};

/** `before`: what was drawn of a graph that has grown, whose order `hierarchy` and `radial` keep */
export const arrange = (
  data: GraphData,
  name: LayoutName,
  options: LayoutOptions,
  seen?: Seen,
  before?: Before,
): Arranged => LAYOUTS[name](data, options, seen, before);

/** A finite place of its own for every node; the same for the same data, options and view */
export const layOut = (
  data: GraphData,
  name: GraphLayout,
  options: LayoutOptions,
  seen?: Seen,
): Places => arrange(data, resolve(data, name, options), options, seen).places;
