// How many pixels a picture of a whole graph of boxes has to one of the page, where it would be larger than can be made.
import { DEV } from "esm-env";

/** A picture or, where it is too large, which share of its scale may be possible: 1 where that is not known */
export type Drawn = CanvasRenderingContext2D | number;
type Draws = (scale: number) => Drawn;

// No picture is made smaller than that by itself: its letters could hardly be read
const LEAST = 0.5;
// So many pixels a browser's canvas takes: in Chromium and in Safari on a Mac, and in Safari on newer and on older phones.
// None tells
const AREAS = [2 ** 28, 2 ** 26, 2 ** 24];
// As sides are whole pixels
const LESS = 0.999;

// The next scale for a picture of so many pixels at 1, where this one is too much
function lowerThan(scale: number, pixels: number): number {
  const scales = AREAS.map((area) => LESS * Math.sqrt(area / pixels));
  return scales.find((it) => it < scale) ?? 0;
}

// The largest scale at which the graphics card says that it can draw it
function mostFor(
  gl: WebGL2RenderingContext,
  { offsetWidth, offsetHeight }: HTMLElement,
): number {
  const side = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
  const [wide, high] = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  return Math.min(
    Math.min(side, wide) / offsetWidth,
    Math.min(side, high) / offsetHeight,
  );
}

// The next scale to try after this one, of whose share something may be possible. The last one is the least
function nextOf(
  { scale, drawn }: { readonly scale: number; readonly drawn: number },
  { least, pixels }: { readonly least: number; readonly pixels: number },
  isLast: boolean,
): number {
  if (isLast) return least;
  const next = drawn < 1 ? drawn * scale : lowerThan(scale, pixels);
  return Math.max(least, next);
}

// The largest of some computed scales at which it can be drawn
function tried(draw: Draws, from: number, least: number, pixels: number) {
  let [scale, drawn] = [from, draw(from)];
  for (let left = AREAS.length; scale > least; left -= 1) {
    if (typeof drawn !== "number") break;
    scale = nextOf({ scale, drawn }, { least, pixels }, left === 0);
    drawn = draw(scale);
  }
  return { scale, drawn };
}

const warningOf = (wanted: number, scale: number) =>
  `SvelteKG: a picture of the whole graph at scale ${wanted} is larger than this browser or its graphics card can make, so it has scale ${scale.toFixed(2)}.`;

/** Draws at this scale or, where that is too large, at one that is as large as can be. That is said once */
export function lowering() {
  let isSaid = false;
  const say = (wanted: number, { scale, drawn }: ReturnType<typeof tried>) => {
    if (isSaid || scale === wanted || typeof drawn === "number") return;
    isSaid = true;
    console.warn(warningOf(wanted, scale));
  };
  return (
    gl: WebGL2RenderingContext,
    element: HTMLElement,
    wanted: number,
    draw: Draws,
  ): Drawn => {
    const pixels = element.offsetWidth * element.offsetHeight;
    const least = Math.min(wanted, LEAST);
    const from = Math.min(wanted, mostFor(gl, element));
    if (from < least) return 1;
    const found = tried(draw, from, least, pixels);
    if (DEV) say(wanted, found);
    return found.drawn;
  };
}
