// A drawing that is as high as its graph needs at 1:1, and where the view begins if it may not be so high. Only a graph
// with a box has a size of its own: it is drawn to scale.
import type { CameraState } from "sigma/types";
import type { DrawnGraph } from "./graph.ts";
import { underButtons } from "./box/bounds.js";
import { unitOf } from "./fit-some.js";
import { lookOf, type Aim, type Begins } from "./keep.js";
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

// As large as at 1:1, or as its width has room, with all of that in view: where the aim says no other zoom
function across({ x }: Needed["box"], width: number, { middle, zoom }: Aim) {
  if (middle && zoom !== undefined) return { x: middle.x, zoom };
  const room = (width - 2 * PADDING) / lengthOf(x);
  return { x: (x[0] + x[1]) / 2, zoom: Math.min(1, room) };
}

// Where the camera is for a graph that is higher than the view: as near to the middle of the aim as shows nothing beyond the
// graph. Without one it is at the top
function within(
  sigma: Seen,
  { box, above }: Needed,
  aim: Aim,
): Partial<CameraState> | undefined {
  const { width, height } = sigma.getDimensions();
  const { x, zoom } = across(box, width, aim);
  const isHigher = lengthOf(box.y) * zoom + above + PADDING > height + 1;
  if (zoom <= 0 || !isHigher) return undefined;
  const top = box.y[1] + (above - height / 2) / zoom;
  const bottom = box.y[0] + (height / 2 - PADDING) / zoom;
  const y = Math.min(top, Math.max(bottom, aim.middle?.y ?? top));
  return {
    ...sigma.graphToFramedGraph({ x, y }),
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
    /** Where the view begins, without a look at the root of the graph, or at its top if there are several */
    first: ((look = { middle }) =>
      (needed && within(sigma, needed, look)) ?? WHOLE) satisfies Begins,
  };
}
export type ContentHeight = ReturnType<typeof contentHeight>;
