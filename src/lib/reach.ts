// The room that a finger has beside a line, which is thinner than any finger, and round a dot that is smaller than one.
import type { Place } from "./layout/place.ts";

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
    extremities: (key: string) => [string, string];
  };
  graphToViewport: (place: Place) => Place;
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

// The events that have met something beside them
const aside = new WeakSet<object>();
/** Whether what an event of the library is on lies beside it, in reach of the finger */
export const isBeside = (event: object): boolean => aside.has(event);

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

// The dot whose middle is the nearest
function dotBy(inner: Meets, at: Place): Near | undefined {
  let near: Near | undefined;
  inner.getGraph().forEachNode((key, node) => {
    const far = farOf(at, inner.graphToViewport(node));
    if (far <= (near?.far ?? DOT)) near = { key, far };
  });
  return near;
}

// Whether the finger is for the dot and not for this line, if there is one. Of a line that bends the way along is that
// between its ends. One from a node to itself has its middle elsewhere
function isFor(inner: Meets, at: Place, { far }: Near, line?: Near): boolean {
  if (!line) return true;
  const graph = inner.getGraph();
  const [from, to] = graph
    .extremities(line.key)
    .map((key) => inner.graphToViewport(graph.getNodeAttributes(key)));
  const [x, y] = [to.x - from.x, to.y - from.y];
  const long = Math.hypot(x, y);
  if (long === 0) return far <= REACH;
  const along =
    ((at.x - (from.x + to.x) / 2) * x + (at.y - (from.y + to.y) / 2) * y) /
    long;
  return far <= NEARER * Math.hypot(along, line.far);
}

/**
 * Has a finger meet what is within its reach: the dot whose middle is the nearest, and where none is near enough the
 * nearest line, while `isOn`. Where a larger node is nearer than any line it is on the ground, as ever
 */
export function giveReach(sigma: object, isOn: () => boolean): void {
  const inner = sigma as Meets;
  const given = inner.getHitAtPosition;
  const exact = (at: Place) => given.call(inner, at);
  const lineBy = (at: Place): Near | undefined => {
    const place = around(inner, at);
    const hit = place && exact(place);
    return hit?.kind === "edge"
      ? { key: hit.key, far: farOf(at, place!) }
      : undefined;
  };
  const near = (at: Place, line: Near | undefined): Hit | undefined => {
    const dot = dotBy(inner, at);
    return dot && isFor(inner, at, dot, line)
      ? { kind: "node", key: dot.key }
      : line && { kind: "edge", key: line.key };
  };
  // `on`: the line under the finger, which is then the nearest of all
  const beside = (at: Place, on?: Hit | null): Hit | null | undefined => {
    const hit = near(at, isOn() ? lineBy(at) : undefined);
    if (!hit || hit.kind === on?.kind) return on;
    aside.add(at);
    return hit;
  };
  inner.getHitAtPosition = (at) => {
    const on = exact(at);
    if (on && on.kind !== "edge") return on;
    return isFinger(at) ? beside(at, on) : on;
  };
}
