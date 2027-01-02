// How many pixels a picture of a whole graph of boxes has to one of the page, where it would be larger than can be made.
import { DEV } from "esm-env";

/** A picture or, where it is too large, which share of its scale may be possible: 1 where that is not known */
export type Drawn = CanvasRenderingContext2D | number;
type Draws = (scale: number) => Drawn;

// Where none of so many scales can be made, none can
const TRIES = 8;
// So many pixels a browser's canvas takes: in Chromium and in Safari on a Mac, and in Safari on newer and on older phones.
// None tells
const AREAS = [2 ** 28, 2 ** 26, 2 ** 24];
// As sides are whole pixels
const LESS = 0.999;

// The next scale for a picture of so many pixels at 1, where this one is too much
function lowerThan(scale: number, pixels: number): number {
  const scales = AREAS.map((area) => LESS * Math.sqrt(area / pixels));
  return scales.find((it) => it < scale) ?? scale / 2;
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

// The largest of some computed scales at which it can be drawn
function tried(draw: Draws, from: number, pixels: number) {
  let [scale, drawn] = [from, draw(from)];
  for (let left = TRIES; left > 1 && typeof drawn === "number"; left -= 1) {
    const isShare = drawn > 0 && drawn < 1;
    scale = isShare ? drawn * scale : lowerThan(scale, pixels);
    drawn = draw(scale);
  }
  return { scale, drawn };
}

const warningOf = (wanted: number, scale: number) =>
  `SvelteKG: a picture of the whole graph at scale ${wanted} is larger than this browser or its graphics card can make, so it has scale ${Number(scale.toPrecision(2))}.`;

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
    const from = Math.min(wanted, mostFor(gl, element));
    const found = tried(draw, from, pixels);
    if (DEV) say(wanted, found);
    return found.drawn;
  };
}
