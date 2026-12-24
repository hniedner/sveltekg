// A hierarchy as its layout answers it, and the room that its dots and names take there. The numbers are the layout's
// own units: one is a pixel at full size.
import type { GraphData } from "../src/lib/data.ts";
import { drawHierarchy } from "../src/lib/layout/hierarchy.ts";
import type { LayoutOptions } from "../src/lib/types.ts";

/** The radius of a dot, the room between it and its name, and the height of a line */
export const DOT = 10;
const BESIDE = DOT + 4;
const LINE = 16;
export const widthOf = (text: string) => 7 * text.length;

export const WIDE = { width: 1280, height: 720 };

export function ranked(
  data: GraphData,
  options: LayoutOptions = {},
  view = WIDE,
) {
  const seen = { width: widthOf, line: LINE, view };
  return drawHierarchy(data, { hierarchyTypes: ["is_a"], ...options }, seen);
}

export interface Box {
  readonly id: string;
  readonly x: readonly [number, number];
  /** Upwards */
  readonly y: readonly [number, number];
}

/** Each name in the room that the layout gives it, over its node or beside it */
export function nameBoxes(
  { nodes }: GraphData,
  { places, names }: ReturnType<typeof ranked>,
): Box[] {
  return nodes.map(({ id, label }): Box => {
    const { x, y } = places.get(id)!;
    const { side, lines, width } = names.get(id)!;
    const wide = Math.min(width, widthOf(label));
    const high = LINE * (widthOf(label) > width ? lines : 1);
    if (side === "above")
      return {
        id,
        x: [x - wide / 2, x + wide / 2],
        y: [y + DOT, y + DOT + high],
      };
    const from = side === "left" ? x - BESIDE - wide : x + BESIDE;
    return { id, x: [from, from + wide], y: [y - high / 2, y + high / 2] };
  });
}

export const dotBoxes = ({ places }: ReturnType<typeof ranked>): Box[] =>
  [...places].map(([id, { x, y }]) => ({
    id,
    x: [x - DOT, x + DOT],
    y: [y - DOT, y + DOT],
  }));

// Touching is not lying on each other
const share = (a: Box["x"], b: Box["x"]) =>
  a[0] < b[1] - 0.5 && b[0] < a[1] - 0.5;
const isOn = (a: Box, b: Box) => share(a.x, b.x) && share(a.y, b.y);

/** Which names lie on another name, or on the dot of another node */
export function covered(
  data: GraphData,
  drawn: ReturnType<typeof ranked>,
): string[] {
  const names = nameBoxes(data, drawn);
  const dots = dotBoxes(drawn);
  return names.flatMap((name, i) => [
    ...names
      .slice(i + 1)
      .filter((other) => isOn(name, other))
      .map((other) => `name ${name.id} on name ${other.id}`),
    ...dots
      .filter((dot) => dot.id !== name.id && isOn(name, dot))
      .map((dot) => `name ${name.id} on dot ${dot.id}`),
  ]);
}

/** Every node with a name of so many letters; `long`: of others, by id */
export const lettered = (
  { nodes, edges }: GraphData,
  letters: number,
  long: Readonly<Record<string, number>> = {},
): GraphData => ({
  nodes: nodes.map(({ id }) => ({
    id,
    label: "m".repeat(long[id] ?? letters),
  })),
  edges,
});
