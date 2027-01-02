// Graphs round one node `middle`, in few words, and how the radial layout draws them in a view. Synthetic data: a name
// is as wide as it has characters, times seven.
import type { GraphData } from "../src/lib/data.ts";
import { arrange } from "../src/lib/layout/layout.ts";
import type { Before } from "../src/lib/layout/radial.ts";
import type { Place } from "../src/lib/layout/place.ts";

export const LINE = 16;
const CHARACTER = 7;

export interface Asked {
  /** The length of each neighbour's name, by kind: the first kind stands at the right, the second at the left */
  readonly kinds?: readonly (readonly number[])[];
  /** So many steps of one child each beyond the first neighbour of each kind */
  readonly deep?: readonly number[];
  /** So many ranks over the middle, one over the other */
  readonly ranks?: number;
  /** So many parents of the middle, side by side */
  readonly parents?: number;
}

const named = (id: string, length: number) => ({
  id,
  label: id.padEnd(length, "x"),
});

export function round({
  kinds = [],
  deep = [],
  ranks = 0,
  parents = 0,
}: Asked): GraphData {
  const nodes = [named("middle", 6)];
  const edges: { source: string; target: string; type: string }[] = [];
  const add = (id: string, length: number, to: string, type: string) => {
    nodes.push(named(id, length));
    edges.push({ source: id, target: to, type });
  };
  const over = (id: string, under: string) => {
    nodes.push(named(id, 6));
    edges.push({ source: under, target: id, type: "is_a" });
  };
  kinds.forEach((lengths, kind) => {
    lengths.forEach((length, i) =>
      add(`k${kind}-${i}`, length, "middle", `kind ${kind}`),
    );
    let last = `k${kind}-0`;
    for (let step = 1; step <= (deep[kind] ?? 0); step += 1) {
      add(`k${kind}-step${step}`, lengths[0], last, "is_a");
      last = `k${kind}-step${step}`;
    }
  });
  for (let i = 1; i <= ranks; i += 1)
    over(`rank${i}`, i === 1 ? "middle" : `rank${i - 1}`);
  for (let i = 0; i < parents; i += 1) over(`parent${i}`, "middle");
  return { nodes, edges };
}

/** So many names of one length */
export const names = (count: number, length = 8): number[] =>
  Array.from({ length: count }, () => length);

export interface Screen {
  readonly width: number;
  readonly height: number;
}

export const WIDE: Screen = { width: 1280, height: 720 };

export function drawn(
  data: GraphData,
  view: Screen = WIDE,
  center: string[] = ["middle"],
  before?: Before,
) {
  const seen = {
    width: (text: string) => CHARACTER * text.length,
    line: LINE,
    view,
  };
  // Without the types a row above the middle that has no room would go into the columns
  const options = { center, hierarchyTypes: ["is_a"] };
  return arrange(data, "radial", options, seen, before);
}

export type Picture = ReturnType<typeof drawn>;

export const at = ({ places }: Picture, id: string): Place => {
  const place = places.get(id);
  if (!place) throw new Error(`no place for ${id}`);
  return place;
};

export const placesOf = (
  picture: Picture,
  isOwn: (id: string) => boolean,
): Place[] =>
  [...picture.places.keys()].filter(isOwn).map((id) => at(picture, id));

/** The neighbours of the middle and what hangs on them */
export const beside = (picture: Picture): Place[] =>
  placesOf(picture, (id) => /^k\d/.test(id));

export const above = (picture: Picture): Place[] =>
  placesOf(picture, (id) => /^(rank|parent)/.test(id));
