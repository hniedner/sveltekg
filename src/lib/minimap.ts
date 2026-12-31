// What the overview map shows, apart from its element.
import type { Place } from "./layout/place.ts";

/** A node on the map, at its place in the graph */
export interface Dot extends Place {
  readonly color: string;
  /** Of a box, its sides in units of the graph */
  readonly w?: number;
  readonly h?: number;
}

/** What of the graph the map has to have room for: each dot, and the corners of each box */
export const reachOf = (dots: readonly Dot[]): Place[] =>
  dots.flatMap(({ x, y, w = 0, h = 0 }) =>
    w
      ? [
          { x: x - w / 2, y: y - h / 2 },
          { x: x + w / 2, y: y + h / 2 },
        ]
      : [{ x, y }],
  );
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

/** `all`: the nodes, and the corners of what is in view, which may be more than the graph */
export function wayOf(all: readonly Place[], { width, height }: Sides): Way {
  const across = rangeOf(all.map(({ x }) => x));
  const down = rangeOf(all.map(({ y }) => y));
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

/** Whether the graph lies the same way in the map */
export const isSameWay = (a: Way | undefined, b: Way): boolean =>
  [0, 100].every((at) => {
    const [from, to] = [a, b].map((way) => way?.from({ x: at, y: at }));
    return from?.x === to!.x && from.y === to!.y;
  });

/** Whether a map of these has nothing new, as after a zoom */
export const isSame = (a: readonly Dot[], b: readonly Dot[]): boolean =>
  a.length === b.length &&
  a.every(({ x, y, color }, i) => {
    const other = b[i];
    const isThere = x === other.x && y === other.y && color === other.color;
    return isThere && a[i].w === other.w && a[i].h === other.h;
  });

// A box to scale, as a rectangle
function paintBox(
  context: CanvasRenderingContext2D,
  { x, y, w, h }: Dot,
  to: Way["to"],
): void {
  const from = to({ x: x - w! / 2, y: y + h! / 2 });
  const end = to({ x: x + w! / 2, y: y - h! / 2 });
  context.fillRect(from.x, from.y, end.x - from.x, end.y - from.y);
}

function paintDot(context: CanvasRenderingContext2D, { x, y }: Place): void {
  context.beginPath();
  context.arc(x, y, RADIUS, 0, 2 * Math.PI);
  context.fill();
}

/** Draws the dots on a canvas of this size. Each by itself: one path for all of a colour takes longer (measured) */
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
  for (const dot of dots) {
    context.fillStyle = dot.color;
    if (dot.w) paintBox(context, dot, to);
    else paintDot(context, to(dot));
  }
}
