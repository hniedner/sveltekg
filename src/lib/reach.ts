// The room that a finger has beside a line, which is thinner than any finger.
import type { Place } from "./layout/place.ts";

/**
 * So many pixels from a line a finger still meets it: together with the other side that is the least size of a target in
 * WCAG 2.2 (2.5.8). Cytoscape.js has 24 pixels there, React Flow 10 on each side
 */
export const REACH = 12;

interface Hit {
  readonly kind: string;
}

/** The part of the drawing library that is read here, its inner ways among them (sigma 4.1.4) */
export interface Meets {
  /** What the library has drawn at a place. It leaves the picture that it reads this from bound */
  getHitAtPosition: (at: Place) => Hit | null;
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

// The events that have met a line beside them
const aside = new WeakSet<object>();
/** Whether what an event of the library is on lies beside it, in reach of the finger */
export const isBeside = (event: object): boolean => aside.has(event);

const isFinger = (at: object): boolean =>
  "original" in at && "touches" in (at.original as Event);

/**
 * Has a finger that comes down beside a line, while `isOn`, meet the nearest one within its reach. What lies under it goes
 * first, and where a node is nearer than any line it is on the ground, as ever: it would drag that node and not the view
 */
export function giveReach(sigma: object, isOn: () => boolean): void {
  const inner = sigma as Meets;
  const given = inner.getHitAtPosition;
  const exact = (at: Place) => given.call(inner, at);
  const beside = (at: Place): Hit | null => {
    const { webGLContext: gl, internals } = inner;
    const scale =
      internals.pixelRatio / internals.settings.pickingDownSizingRatio;
    const reach = Math.ceil(REACH * scale);
    const across = 2 * reach + 1;
    const pixels = new Uint32Array(across * across);
    // As the library reckons its one pixel: from below
    const high =
      gl.drawingBufferHeight / internals.settings.pickingDownSizingRatio;
    const [x, y] = [Math.floor(at.x * scale), Math.floor(high - at.y * scale)];
    gl.readPixels(
      ...([x - reach, y - reach, across, across] as const),
      ...([gl.RGBA, gl.UNSIGNED_BYTE] as const),
      new Uint8Array(pixels.buffer),
    );
    const [near] = nearest(pixels, across);
    // In the middle of that pixel, or the library could round to the next
    const hit =
      near &&
      exact({
        x: (x + near.x + 0.5) / scale,
        y: (high - y - near.y - 0.5) / scale,
      });
    if (hit?.kind !== "edge") return null;
    aside.add(at);
    return hit;
  };
  inner.getHitAtPosition = (at) =>
    exact(at) ?? (isOn() && isFinger(at) ? beside(at) : null);
}
