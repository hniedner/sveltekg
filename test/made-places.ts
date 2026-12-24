// Places that no forces made, so that a test knows how the nodes lie before they are turned and stretched.
import type { GraphData } from "../src/lib/data.ts";
import { framed, frameOf } from "../src/lib/layout/frame.ts";
import { boxOf, type Place, type Places } from "../src/lib/layout/place.ts";
import { UNSEEN, type Seen } from "../src/lib/layout/seen.ts";
import { graph, random } from "./graphs.ts";

export interface Lying {
  readonly data: GraphData;
  readonly places: Places;
}

/** The nodes `n0`, `n1`… at these places, with edges by their numbers */
export function lying(
  places: readonly Place[],
  edges: readonly (readonly [number, number])[] = [],
): Lying {
  const ids = places.map((_, i) => `n${i}`);
  return {
    data: graph(
      ids.join(" "),
      edges.map(([from, to]) => `n${from}>n${to}`).join(" "),
    ),
    places: new Map(places.map((place, i) => [ids[i], place])),
  };
}

/** A view of this size, else as `UNSEEN` */
export const seenIn = (width: number, height: number): Seen => ({
  ...UNSEEN,
  view: { width, height },
});

/** The places as they are seen, and the sides of the box around them */
export function asSeen({ data, places }: Lying, seen: Seen = UNSEEN) {
  const frame = frameOf(data, places, seen);
  const at = new Map(
    [...places].map(([id, place]) => [id, framed(place, frame)]),
  );
  const { x, y } = boxOf(at);
  return { at, wide: x[1] - x[0], high: y[1] - y[0] };
}

/** `count` places strewn evenly over a disc, as far across as it is high */
export function disc(count: number, seed = 1): Place[] {
  const next = random(seed);
  return Array.from({ length: count }, () => {
    const [far, turn] = [200 * Math.sqrt(next()), 2 * Math.PI * next()];
    return { x: far * Math.cos(turn), y: far * Math.sin(turn) };
  });
}

export const radians = (degrees: number) => (degrees * Math.PI) / 180;
