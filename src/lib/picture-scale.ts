// How many pixels a picture of a whole graph of boxes has to one of the page, where it would be larger than can be made.
import { DEV } from "esm-env";

interface TooLarge {
  /** As much of the scale as can be drawn, if that is known */
  readonly share: number | undefined;
}
export type Drawn = CanvasRenderingContext2D | TooLarge;
type Draws = (scale: number) => Drawn;

export const isTooLarge = (drawn: Drawn): drawn is TooLarge => "share" in drawn;

// Where none of so many scales can be made, none can
const TRIES = 8;
// So many pixels a picture gets at most. For a moment it is there some four times, and a graphics card that is asked for too
// many takes the drawing away from the page
const MOST = 2 ** 25;
// So many a canvas takes in Safari on a phone, which does not tell it
const PHONE = 2 ** 24;
// As sides are whole pixels
const LESS = 0.999;

const scaleFor = (most: number, pixels: number) =>
  LESS * Math.sqrt(most / pixels);

// The next scale for a picture of so many pixels at 1, where this one is too much
function lowerThan(scale: number, { share }: TooLarge, pixels: number): number {
  if (share && share < 1) return share * scale;
  const onPhone = scaleFor(PHONE, pixels);
  return onPhone < scale ? onPhone : scale / 2;
}

// The largest scale for so many pixels at which the graphics card says that it can draw the sides
function mostFor(
  gl: WebGL2RenderingContext,
  { offsetWidth, offsetHeight }: HTMLElement,
): number {
  const side = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
  const [wide, high] = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  return Math.min(
    Math.min(side, wide) / offsetWidth,
    Math.min(side, high) / offsetHeight,
    scaleFor(MOST, offsetWidth * offsetHeight),
  );
}

// The largest of some computed scales at which it can be drawn. What was drawn when the card gave up is no picture
function tried(
  gl: WebGL2RenderingContext,
  draw: Draws,
  from: number,
  pixels: number,
): { scale: number; drawn: Drawn } {
  let scale = from;
  for (let left = TRIES; left > 0; left -= 1) {
    const drawn = draw(scale);
    if (gl.isContextLost()) break;
    if (!isTooLarge(drawn)) return { scale, drawn };
    scale = lowerThan(scale, drawn, pixels);
  }
  return { scale, drawn: { share: undefined } };
}

const warningOf = (wanted: number, scale: number) =>
  `SvelteKG: a picture of the whole graph at scale ${wanted} would have more pixels than it can get, so it has scale ${Number(scale.toPrecision(2))}.`;

/** Draws at this scale or, where that is too large, at one that is as large as can be. That is said once */
export function lowering() {
  let isSaid = false;
  const say = (wanted: number, { scale, drawn }: ReturnType<typeof tried>) => {
    if (isSaid || scale === wanted || isTooLarge(drawn)) return;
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
    const found = tried(gl, draw, from, pixels);
    if (DEV) say(wanted, found);
    return found.drawn;
  };
}
