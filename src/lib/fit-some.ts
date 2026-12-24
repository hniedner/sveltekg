// The camera that has some of the nodes in view.
import type { CameraState } from "sigma/types";
import { boxOf, type Places } from "./layout/place.js";
import { WHOLE, type Measured } from "./measure.js";
import { middleOf, withRoom, withSides, zoomOf, type End } from "./room.js";
import type { Seen } from "./view.ts";

/**
 * Where the names of these nodes end, by their keys, that show at a zoom, in pixels to a unit of the graph, at which the
 * camera has this ratio
 */
export type Reach = (
  this: void,
  keys: readonly string[],
  zoom: number,
  ratio: number,
) => readonly End[];

type Sees = Pick<
  Seen,
  "getGraph" | "getDimensions" | "graphToFramedGraph" | "framedGraphToViewport"
>;

/** How long one unit of the graph is on the screen, now or as if the camera were there */
export function unitOf(
  sigma: Sees,
  seen?: { readonly cameraState: CameraState },
): number {
  const [from, to] = [0, 1].map((x) =>
    sigma.framedGraphToViewport(sigma.graphToFramedGraph({ x, y: 0 }), seen),
  );
  return Math.hypot(to.x - from.x, to.y - from.y);
}

type Box = ReturnType<typeof boxOf>;

// Whether all of a box is in view where the whole graph is
function isInWhole(sigma: Sees, { x, y }: Box): boolean {
  const { width, height } = sigma.getDimensions();
  return [0, 1].every((i) => {
    const corner = sigma.graphToFramedGraph({ x: x[i], y: y[i] });
    const at = sigma.framedGraphToViewport(corner, { cameraState: WHOLE });
    return Math.min(at.x, width - at.x, at.y, height - at.y) >= 0;
  });
}

const placesOf = (sigma: Sees, keys: readonly string[]): Places =>
  new Map(
    keys.map((key) => {
      const { x, y } = sigma.getGraph().getNodeAttributes(key);
      return [key, { x, y }] as const;
    }),
  );

/**
 * With their names, but no closer than the view goes to one node, nor further off than all nodes are seen: where the names
 * would need that, the whole graph is shown, which has room for them. One node alone is in the middle
 */
export const fitter =
  (sigma: Sees, { near }: Pick<Measured, "near">, reach: Reach) =>
  (keys: readonly string[]): Partial<CameraState> => {
    const view = sigma.getDimensions();
    const whole = unitOf(sigma, { cameraState: WHOLE });
    // A view may have no room at all
    const ratioOf = (box: Box) => {
      const zoom = zoomOf(box, view);
      return zoom > 0 ? whole / zoom : 1;
    };
    const boxFor = (of: readonly string[]) =>
      withSides(boxOf(placesOf(sigma, of)));
    const ends = (zoom: number) =>
      keys.length > 1 ? reach(keys, zoom, whole / zoom) : [];
    const plain = boxFor(keys);
    const roomy = withRoom(plain, view, ends, whole / near());
    const furthest = Math.max(1, ratioOf(boxFor(sigma.getGraph().nodes())));
    const isTooFar = ratioOf(roomy) > furthest;
    if (isTooFar && isInWhole(sigma, plain)) return WHOLE;
    const box = isTooFar ? plain : roomy;
    return {
      ...sigma.graphToFramedGraph(middleOf(box)!),
      ratio: ratioOf(box),
    };
  };
