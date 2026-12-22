import type { GraphData } from "../data.ts";

/** Where a node stands; `y` grows upwards */
export interface Place {
  readonly x: number;
  readonly y: number;
}
/** By node id */
export type Places = ReadonlyMap<string, Place>;

/** `count` places evenly on a circle around a point, from an angle on */
export const onCircle = (
  { x, y }: Place,
  radius: number,
  count: number,
  from = 0,
): Place[] =>
  Array.from({ length: count }, (_, index) => {
    const angle = from + (2 * Math.PI * index) / count;
    return { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) };
  });

/** `count` places in rows from left to right and downwards, about as many rows as columns */
export function inRows(count: number, topLeft: Place, gap: number): Place[] {
  const columns = Math.ceil(Math.sqrt(count));
  return Array.from({ length: count }, (_, index) => ({
    x: topLeft.x + gap * (index % columns),
    y: topLeft.y - gap * Math.floor(index / columns),
  }));
}

/** The box around the places */
export function boxOf(places: Places): {
  x: [number, number];
  y: [number, number];
} {
  const span = (values: number[]): [number, number] => {
    const [first = 0] = values;
    return values.reduce<[number, number]>(
      ([low, high], value) => [Math.min(low, value), Math.max(high, value)],
      [first, first],
    );
  };
  const all = [...places.values()];
  return { x: span(all.map(({ x }) => x)), y: span(all.map(({ y }) => y)) };
}

/** Each node's neighbours, along edges of either direction and in their order; one of several edges counts each time */
export function neighbours({ nodes, edges }: GraphData): Map<string, string[]> {
  const near = new Map(nodes.map(({ id }) => [id, [] as string[]]));
  for (const { source, target } of edges) {
    near.get(source)?.push(target);
    near.get(target)?.push(source);
  }
  return near;
}
