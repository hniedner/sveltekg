// A made-up graph round `middle` in few words, drawn by the radial layout in a view. A character is seven pixels wide.
import type { GraphData } from "../src/lib/data.ts";
import { arrange } from "../src/lib/layout/layout.ts";
import { pointOn, type Line } from "../src/lib/layout/line.ts";
import type { Place } from "../src/lib/layout/place.ts";

export const WIDE = { width: 1280, height: 720 };
export const NARROW = { width: 390, height: 480 };

export const ids = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${prefix}${i}`);

/** An edge for each `source>target`, of the type after a colon or `is_a` */
export const edgesOf = (...words: string[]) =>
  words.map((word) => {
    const [source, target, type = "is_a"] = word.split(/[>:]/);
    return { source, target, type };
  });

export function draw(
  edges: GraphData["edges"],
  view = WIDE,
  center = ["middle"],
  labelOf = (id: string) => id,
) {
  const all = edges.flatMap(({ source, target }) => [source, target]);
  const data = {
    nodes: [...new Set([...center, ...all])].map((id) => ({
      id,
      label: labelOf(id),
    })),
    edges,
  };
  const drawn = arrange(
    data,
    "radial",
    { center, hierarchyTypes: ["is_a"] },
    { width: (text) => 7 * text.length, line: 16, view },
  );
  const at = (id: string): Place => drawn.places.get(id)!;
  // Each edge with its line and the places of its ends
  const runs = edges.map(({ source, target }, i) => {
    const line: Line = drawn.lines![i];
    const [a, b] = [at(source), at(target)];
    const on = (share: number) => pointOn(line, a, b, share);
    return { source, target, line, a, b, on };
  });
  return { ...drawn, data, at, runs };
}

/** So many points along a line, its ends left out */
export const along = (on: (share: number) => Place, count = 199) =>
  Array.from({ length: count }, (_, i) => on((i + 1) / (count + 1)));

/** In a narrow view with names so long that it has one column */
export const drawNarrow = (
  edges: GraphData["edges"],
  center = ["middle"],
  view = NARROW,
) =>
  draw(
    edges,
    view,
    center,
    (id) => `the made-up name of ${id}, and more of it to say`,
  );
