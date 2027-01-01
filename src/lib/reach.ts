// The room that a finger has beside a line, which is thinner than any finger, and round a dot that is smaller than one.
import type { Place } from "./layout/place.ts";

/**
 * So many pixels from a line, or from the middle of a dot, a finger still meets it: together with the other side that is the least size of a target in
 * WCAG 2.2 (2.5.8). Cytoscape.js has 24 pixels there, React Flow 10 on each side
 */
export const REACH = 12;

interface Hit {
  readonly kind: string;
  readonly key: string;
}

/** The part of the drawing library that is read here, its inner ways among them (sigma 4.1.4) */
export interface Meets {
  /** What the library has drawn at a place. It leaves the picture that it reads this from bound */
  getHitAtPosition: (at: Place) => Hit | null | undefined;
  getGraph: () => { getNodeAttributes: (key: string) => Place };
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

/** A place on each thing that is drawn within reach, the nearest first */
function around(inner: Meets, at: Place): Place[] {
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
  // In the middle of that pixel, or the library could round to the next
  return nearest(pixels, across).map((near) => ({
    x: (x + near.x + 0.5) / scale,
    y: (high - y - near.y - 0.5) / scale,
  }));
}

// The dot whose middle is the nearest within reach
function dotIn(inner: Meets, at: Place, hits: readonly Hit[]): Hit | undefined {
  const farOf = ({ key }: Hit): number => {
    const place = inner.getGraph().getNodeAttributes(key);
    const { x, y } = inner.graphToViewport(place);
    return Math.hypot(x - at.x, y - at.y);
  };
  return hits
    .filter(({ kind }) => kind === "node")
    .map((hit) => ({ hit, far: farOf(hit) }))
    .filter(({ far }) => far <= REACH)
    .sort((a, b) => a.far - b.far)[0]?.hit;
}

/**
 * Has a finger, while `isOn`, meet what is within its reach: first a dot whose middle is, also where a line is under the
 * finger, and then the nearest line. Where a larger node is nearer than any line it is on the ground, as ever
 */
export function giveReach(sigma: object, isOn: () => boolean): void {
  const inner = sigma as Meets;
  const given = inner.getHitAtPosition;
  const exact = (at: Place) => given.call(inner, at);
  // `line`: what is under the finger. The nearest of all is that line then
  const beside = (at: Place, line?: Hit | null): Hit | undefined => {
    const hits = around(inner, at).flatMap((place) => exact(place) ?? []);
    const near = hits.slice(0, 1).find(({ kind }) => kind === "edge");
    const hit = dotIn(inner, at, hits) ?? near;
    if (hit?.kind !== line?.kind) aside.add(at);
    return hit;
  };
  inner.getHitAtPosition = (at) => {
    const on = exact(at);
    if (on && on.kind !== "edge") return on;
    return isOn() && isFinger(at) ? beside(at, on) : on;
  };
}
