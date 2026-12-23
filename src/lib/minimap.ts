// What the overview map shows, apart from its element.
import type { Place } from "./layout/place.ts";

/** A node on the map, at its place in the graph */
export interface Dot extends Place {
  readonly color: string;
}
export interface Sides {
  readonly width: number;
  readonly height: number;
}

// Of a dot, and between the outermost ones and the edge, in pixels
const RADIUS = 2;
const MARGIN = 10;

/** How the graph lies in the map: the same scale along both sides, all of it in the middle, y upwards */
export interface Way {
  readonly to: (place: Place) => Place;
  readonly from: (spot: Place) => Place;
}

const rangeOf = (values: readonly number[]) => {
  let [least, most] = [Infinity, -Infinity];
  for (const value of values) {
    least = Math.min(least, value);
    most = Math.max(most, value);
  }
  return { middle: (least + most) / 2, length: most - least };
};

export function wayOf(dots: readonly Dot[], { width, height }: Sides): Way {
  const across = rangeOf(dots.map(({ x }) => x));
  const down = rangeOf(dots.map(({ y }) => y));
  // Nodes on one place have a unit of the graph
  const least = across.length + down.length === 0 ? 1 : 0;
  const scale = Math.min(
    Math.max(1, width - 2 * MARGIN) / Math.max(least, across.length),
    Math.max(1, height - 2 * MARGIN) / Math.max(least, down.length),
  );
  return {
    to: ({ x, y }) => ({
      x: width / 2 + (x - across.middle) * scale,
      y: height / 2 - (y - down.middle) * scale,
    }),
    from: ({ x, y }) => ({
      x: across.middle + (x - width / 2) / scale,
      y: down.middle - (y - height / 2) / scale,
    }),
  };
}

/** Whether a map of these has nothing new, as after a zoom */
export const isSame = (a: readonly Dot[], b: readonly Dot[]): boolean =>
  a.length === b.length &&
  a.every(({ x, y, color }, i) => {
    const other = b[i];
    return x === other.x && y === other.y && color === other.color;
  });

/** Draws the dots on a canvas of this size, each colour in one go */
export function paint(
  canvas: HTMLCanvasElement,
  dots: readonly Dot[],
  { to }: Way,
  { width, height }: Sides,
): void {
  const ratio = window.devicePixelRatio;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext("2d")!;
  context.scale(ratio, ratio);
  const byColor = new Map<string, Path2D>();
  for (const dot of dots) {
    const path = byColor.get(dot.color) ?? new Path2D();
    byColor.set(dot.color, path);
    const { x, y } = to(dot);
    path.moveTo(x + RADIUS, y);
    path.arc(x, y, RADIUS, 0, 2 * Math.PI);
  }
  byColor.forEach((path, color) => {
    context.fillStyle = color;
    context.fill(path);
  });
}
