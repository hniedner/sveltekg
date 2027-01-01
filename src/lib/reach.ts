// The room that a finger has beside a line, which is thinner than any finger, and round a dot that is smaller than one.
import { middleOf, type Drawn } from "./edge-line.js";
import { isIn } from "./in-view.js";
import type { Place } from "./layout/place.ts";
import type { Sides } from "./names/choice.ts";

/**
 * So many pixels from a line a finger still meets it: together with the other side that is the least size of a target in
 * WCAG 2.2 (2.5.8). Cytoscape.js has 24 pixels there, React Flow 10 on each side
 */
export const REACH = 12;
/** The same from the middle of a dot: half of the 44 that Apple asks for, and WCAG 2.2 for its highest level (2.5.5) */
export const DOT = 22;
// A dot goes before a line unless the finger is so many times nearer to the middle of that. Of lines 33 to 51 pixels long 95
// of 100 taps then meet what was meant, be it the line or the dot (simulated: up to 15 pixels off a dot, 10 off a middle)
const NEARER = 1.6;

interface Hit {
  readonly kind: string;
  readonly key: string;
}

/** The part of the drawing library that is read here, its inner ways among them (sigma 4.1.4) */
export interface Meets {
  /** What the library has drawn at a place. It leaves the picture that it reads this from bound */
  getHitAtPosition: (at: Place) => Hit | null | undefined;
  getGraph: () => {
    getNodeAttributes: (key: string) => Place;
    forEachNode: (tell: (key: string, node: Place) => void) => void;
    getEdgeAttributes: (key: string) => Drawn;
    extremities: (key: string) => [string, string];
  };
  graphToViewport: (place: Place) => Place;
  getDimensions: () => Sides;
  readonly webGLContext: WebGL2RenderingContext;
  readonly internals: {
    readonly pixelRatio: number;
    readonly settings: { readonly pickingDownSizingRatio: number };
  };
}

/**
 * The places within reach where anything is drawn, as steps from the middle of a square of pixels, the nearest first and
 * one of each thing. `across` is the square's side, and each pixel is a number that only the ground has as 0
 */
export function nearest(pixels: Uint32Array, across: number): Place[] {
  const middle = (across - 1) / 2;
  const far = ({ x, y }: Place) => Math.hypot(x, y);
  const first = new Map<number, Place>();
  pixels.forEach((thing, i) => {
    const at = { x: (i % across) - middle, y: Math.floor(i / across) - middle };
    const before = first.get(thing);
    if (thing && far(at) <= Math.min(middle, before ? far(before) : middle))
      first.set(thing, at);
  });
  return [...first.values()].sort((a, b) => far(a) - far(b));
}

/** The line under a finger that is on a dot beside it */
export interface LineUnder {
  readonly key: string;
  /** The finger is so near to the middle of the line that it would be on that if anybody listened to lines */
  readonly isMiddle: boolean;
}

// The events that have met something beside them, and the line that each of them is on, if any
const aside = new WeakMap<object, LineUnder | undefined>();
/** Whether what an event of the library is on lies beside it, in reach of the finger */
export const isBeside = (event: object): boolean => aside.has(event);
export const lineUnder = (event: object): LineUnder | undefined =>
  aside.get(event);

const isFinger = (at: object): boolean =>
  "original" in at && "touches" in (at.original as Event);

/** The nearest of what is drawn within reach of a line, as a place on it */
function around(inner: Meets, at: Place): Place | undefined {
  const { webGLContext: gl, internals } = inner;
  const down = internals.settings.pickingDownSizingRatio;
  const scale = internals.pixelRatio / down;
  const reach = Math.ceil(REACH * scale);
  const across = 2 * reach + 1;
  const pixels = new Uint32Array(across * across);
  // As the library reckons its one pixel: from below
  const high = gl.drawingBufferHeight / down;
  const [x, y] = [Math.floor(at.x * scale), Math.floor(high - at.y * scale)];
  gl.readPixels(
    ...([x - reach, y - reach, across, across] as const),
    ...([gl.RGBA, gl.UNSIGNED_BYTE] as const),
    new Uint8Array(pixels.buffer),
  );
  const [near] = nearest(pixels, across);
  // In the middle of that pixel, or the library could round to the next
  return (
    near && {
      x: (x + near.x + 0.5) / scale,
      y: (high - y - near.y - 0.5) / scale,
    }
  );
}

const farOf = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y);

interface Near {
  readonly key: string;
  readonly far: number;
}

// The dot whose middle is the nearest, and in view: of one at the rim only the part that is seen is met
function dotBy(inner: Meets, at: Place): Near | undefined {
  const view = inner.getDimensions();
  let near: Near | undefined;
  inner.getGraph().forEachNode((key, node) => {
    const middle = inner.graphToViewport(node);
    const far = farOf(at, middle);
    if (far <= (near?.far ?? DOT) && isIn(middle, view)) near = { key, far };
  });
  return near;
}

// Whether the finger is for the dot and not for this line, if there is one
function isFor(inner: Meets, at: Place, { far }: Near, line?: string): boolean {
  if (line === undefined) return true;
  const graph = inner.getGraph();
  const [from, to] = graph
    .extremities(line)
    .map((key) => inner.graphToViewport(graph.getNodeAttributes(key)));
  // One from a node to itself has its middle elsewhere
  if (farOf(from, to) === 0) return far <= REACH;
  return (
    far <= NEARER * farOf(at, middleOf(from, to, graph.getEdgeAttributes(line)))
  );
}

/**
 * Has a finger meet what is within its reach: the dot whose middle is the nearest, and where none is near enough the
 * nearest line, while `isOn`. Where a larger node is nearer than any line it is on the ground, as ever
 */
export function giveReach(sigma: object, isOn: () => boolean): void {
  const inner = sigma as Meets;
  const given = inner.getHitAtPosition;
  const exact = (at: Place) => given.call(inner, at);
  const lineBy = (at: Place): string | undefined => {
    if (!isOn()) return undefined;
    const place = around(inner, at);
    const hit = place && exact(place);
    return hit?.kind === "edge" ? hit.key : undefined;
  };
  // In the middle of a line too, where nobody listens to lines
  const onDot = (at: Place, dot: Near, on?: Hit | null): Hit => {
    const line = on
      ? { key: on.key, isMiddle: !isFor(inner, at, dot, on.key) }
      : undefined;
    aside.set(at, line);
    return { kind: "node", key: dot.key };
  };
  // `on`: the line under the finger, which is then the nearest of all
  const beside = (at: Place, on?: Hit | null): Hit | null | undefined => {
    const [dot, line] = [dotBy(inner, at), lineBy(at)];
    if (dot && isFor(inner, at, dot, line)) return onDot(at, dot, on);
    if (on || line === undefined) return on;
    aside.set(at, undefined);
    return { kind: "edge", key: line };
  };
  inner.getHitAtPosition = (at) => {
    const on = exact(at);
    if (on && on.kind !== "edge") return on;
    return isFinger(at) ? beside(at, on) : on;
  };
}
