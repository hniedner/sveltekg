// What a developer is told of boxes that will not be read well. In a development build only, and once each.
import { DEV } from "esm-env";
import type { Rgb } from "../colours.ts";
import type { GraphData } from "../data.ts";
import type { GraphColor } from "../types.ts";
import type { DrawnBox } from "./drawn.ts";
import type { BoxStyles } from "./styles.ts";
import type { Tools } from "./tools.ts";

// As WCAG asks of letters of this size
const READABLE = 4.5;

const sides = (color: GraphColor) =>
  typeof color === "string" ? [color, color] : [color.light, color.dark];

// Of a fill that covers: through any other one sees the ground, which nobody knows here
const covering = (
  { channelsOf, rgbOf }: Tools,
  color: string,
): Rgb | undefined => {
  const channels = channelsOf(color);
  return (channels[3] ?? 1) === 1 ? rgbOf(channels) : undefined;
};

function isPale(tools: Tools, fill: GraphColor, text: GraphColor): boolean {
  const { channelsOf, contrast, rgbOf } = tools;
  const texts = sides(text);
  return sides(fill).some((side, i) => {
    const under = covering(tools, side);
    return !!under && contrast(rgbOf(channelsOf(texts[i])), under) < READABLE;
  });
}

interface Placed {
  readonly x: number;
  readonly y: number;
  readonly box: DrawnBox;
}

const isOver = (a: Placed, b: Placed) =>
  Math.abs(a.x - b.x) < (a.box.w + b.box.w) / 2 &&
  Math.abs(a.y - b.y) < (a.box.h + b.box.h) / 2;

// How many of them overlap another. By their left sides, so that few are compared
function overlapping(all: readonly Placed[]): number {
  const left = ({ x, box }: Placed) => x - box.w / 2;
  const sorted = [...all].sort((a, b) => left(a) - left(b));
  const found = new Set<Placed>();
  sorted.forEach((one, i) => {
    const right = one.x + one.box.w / 2;
    for (let at = i + 1; at < sorted.length; at += 1) {
      if (left(sorted[at]) >= right) return;
      if (isOver(one, sorted[at])) found.add(one).add(sorted[at]);
    }
  });
  return found.size;
}

export class Warnings {
  readonly #tools: Tools;
  #isPale = false;
  #isClose = false;

  constructor(tools: Tools) {
    this.#tools = tools;
  }

  colors({ nodes }: GraphData, boxes: Pick<BoxStyles, "of" | "styleOf">): void {
    if (!DEV || this.#isPale) return;
    this.#isPale = nodes.some((node) => {
      const text = boxes.of(node)?.textColor;
      return !!text && isPale(this.#tools, boxes.styleOf(node).color, text);
    });
    if (this.#isPale)
      console.warn(
        "SvelteKG: the textColor of a box is under 4.5:1 on its fill and hard to read.",
      );
  }

  places(
    places: ReadonlyMap<string, { readonly x: number; readonly y: number }>,
    of: (id: string) => DrawnBox | undefined,
  ): void {
    if (!DEV || this.#isClose) return;
    const placed = [...places].flatMap(([id, { x, y }]) => {
      const box = of(id);
      return box ? [{ x, y, box }] : [];
    });
    this.#isClose = 2 * overlapping(placed) > placed.length;
    if (this.#isClose)
      console.warn(
        "SvelteKG: most boxes overlap where the layout put them. Its places are pixels at 1:1: room.sizeOf tells how large each node is.",
      );
  }
}
