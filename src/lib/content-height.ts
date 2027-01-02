// A drawing that is as high as its graph needs at 1:1, and where the view begins if it may not be so high. Only a graph
// with a box has a size of its own: it is drawn to scale.
import type { CameraState } from "sigma/types";
import type { DrawnGraph } from "./graph.ts";
import { underButtons } from "./box/bounds.js";
import { unitOf } from "./fit-some.js";
import { lookOf, type Begins } from "./keep.js";
import type { Naming } from "./layout/naming.ts";
import type { boxOf, Place, Places } from "./layout/place.ts";
import { WHOLE } from "./measure.js";
import type { Cover, Movement } from "./names/choice.ts";
import { middleOf, PADDING } from "./room.js";
import { hasOwnHeight } from "./sizing.js";
import type { Seen } from "./view.ts";

// What the stylesheet makes the height of, held to `--skg-max-height`
const HIGH = "--skg-content";

/** What it needs of the view */
interface Sees {
  /** All of these places with their boxes */
  readonly bounds: (places: Places) => ReturnType<typeof boxOf>;
  readonly isScaled: () => boolean;
  readonly limit: (ratio: number) => void;
}

interface Needed {
  readonly box: ReturnType<typeof boxOf>;
  /** What is left free over the graph, for the buttons too */
  readonly above: number;
  readonly high: number;
}

const lengthOf = ([from, to]: readonly [number, number]) => to - from;

function neededBy(
  graph: DrawnGraph,
  box: Needed["box"],
  width: number,
  buttons: Cover | undefined,
): Needed {
  const high = lengthOf(box.y) + 2 * PADDING;
  const view = { width, height: high };
  const under = underButtons(graph, buttons, middleOf(box)!, view, 1);
  // A box may come to lie on the line under the buttons, and a little further down
  const lower = under.map(({ y, up }) => up + 8 - (PADDING + box.y[1] - y));
  const more = Math.max(0, ...lower);
  return { box, above: PADDING + more, high: high + more };
}

const into = (at: number, least: number, most: number) =>
  Math.min(most, Math.max(least, at));

// Where the camera is for a graph that is higher than the view: as large as at 1:1, or as its width has room, with all of
// that in view. In its middle it has `held`, or is as near to that as shows nothing beyond the graph, or else `first`, or
// the top where there is none
function within(
  sigma: Seen,
  { box, above }: Needed,
  first?: Place,
  held?: Place,
): Partial<CameraState> | undefined {
  const { width, height } = sigma.getDimensions();
  const zoom = Math.min(1, (width - 2 * PADDING) / lengthOf(box.x));
  const isHigher = lengthOf(box.y) * zoom + above + PADDING > height + 1;
  if (zoom <= 0 || !isHigher) return undefined;
  const half = (width / 2 - PADDING) / zoom;
  const top = box.y[1] + (above - height / 2) / zoom;
  const bottom = box.y[0] + (height / 2 - PADDING) / zoom;
  const { x } = held ?? middleOf(box)!;
  const { y } = held ?? first ?? { y: top };
  return {
    ...sigma.graphToFramedGraph({
      x: into(x, box.x[1] - half, box.x[0] + half),
      y: into(y, bottom, top),
    }),
    ratio: unitOf(sigma, { cameraState: WHOLE }) / zoom,
    angle: 0,
  };
}

// The one node that stands under no other
function rootOf({ order, parents }: Naming): string | undefined {
  const all = order.filter((id) => !parents.has(id));
  return all.length === 1 ? all[0] : undefined;
}

type Library = Seen & { resize(force: boolean): unknown };

// For the height that the element has by now: what the view shows stays as large, and what is at its upper edge stays there
function resizer(sigma: Library, drawing: HTMLElement, limit: Sees["limit"]) {
  return () => {
    const before = sigma.getDimensions().height;
    const { clientHeight: height } = drawing;
    if (height === 0 || height === before) return;
    const camera = sigma.getCamera();
    const { middle, zoom } = lookOf(sigma, camera.getState());
    sigma.resize(true);
    const ratio = unitOf(sigma, { cameraState: WHOLE }) / zoom;
    const y = middle.y + (before - height) / 2 / zoom;
    limit(ratio);
    camera.setState({ ...sigma.graphToFramedGraph({ x: middle.x, y }), ratio });
  };
}

/** `buttons`: those that lie over the drawing */
export function contentHeight(
  sigma: Library,
  drawing: HTMLElement,
  { bounds, isScaled, limit }: Sees,
  buttons: () => Cover | undefined,
) {
  let isAsked = false;
  // Something else stands for a layout that has yet to answer
  let isStandIn = false;
  let needed: Needed | undefined;
  let root: string | undefined;
  // Where the root stands, if there is one
  let middle: Place | undefined;
  const resize = resizer(sigma, drawing, limit);
  const measure = (places: Places) =>
    neededBy(
      sigma.getGraph(),
      bounds(places),
      sigma.getDimensions().width,
      buttons(),
    );
  const isOn = () => isAsked && isScaled() && hasOwnHeight(drawing);
  const { style } = drawing;
  const change = (places: Places) => {
    const before = needed;
    middle = places.get(root!);
    needed = isOn() ? measure(places) : undefined;
    if (needed) style.setProperty(HIGH, `${Math.ceil(needed.high)}px`);
    else style.removeProperty(HIGH);
    if (needed ?? before) resize();
  };
  const place = (places: Places, arrived: boolean) => {
    if (arrived && !isStandIn) change(places);
  };
  return {
    /** The application wishes it, or no longer */
    ask(this: void, is: boolean) {
      isAsked = is;
    },
    /** The nodes are at these places, if they have arrived: to be called before the view goes there */
    place,
    /** As `place`, of a graph that has just been drawn */
    shown(
      this: void,
      places: Places,
      movement: Pick<Movement, "arrived" | "isStandIn" | "naming">,
    ) {
      isStandIn = movement.isStandIn === true;
      root = movement.naming && rootOf(movement.naming);
      place(places, movement.arrived);
    },
    /** Where the view begins, with the root in its middle, or at the top if there are several */
    first: ((held) =>
      (needed && within(sigma, needed, middle, held)) ??
      WHOLE) satisfies Begins,
  };
}
export type ContentHeight = ReturnType<typeof contentHeight>;
