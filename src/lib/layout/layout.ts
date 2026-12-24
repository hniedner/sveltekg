// Where the nodes stand, by layout. No module here knows the drawing library or needs a browser.
import type { GraphData } from "../data.ts";
import type { GraphLayout, LayoutOptions, ResolvedLayout } from "../types.ts";
import { automatic } from "./auto.js";
import type { Drawn } from "./drawn.ts";
import { force } from "./force-seen.js";
import { drawHierarchy, type DrawnHierarchy } from "./hierarchy.js";
import { inRows, type Places } from "./place.js";
import { drawRadial, type Before } from "./radial.js";
import { concentric } from "./rings.js";
import type { Seen } from "./seen.ts";

export type LayoutName = ResolvedLayout;

function grid({ nodes }: GraphData): Places {
  const places = inRows(nodes.length, { x: 0, y: 0 }, 80);
  return new Map(nodes.map(({ id }, index) => [id, places[index]]));
}

const isLayout = (name: GraphLayout): name is LayoutName =>
  Object.hasOwn(LAYOUTS, name);

/** The layout that `name` stands for with this data; a name that is none of them, as from an address, is `auto` */
export const resolve = (
  data: GraphData,
  name: GraphLayout,
  options: LayoutOptions,
): LayoutName => (isLayout(name) ? name : automatic(data, options));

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
    drawHierarchy(data, options, seen, before?.places),
  radial: drawRadial,
  force: (data, _, seen) => ({ places: force(data, seen) }),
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
