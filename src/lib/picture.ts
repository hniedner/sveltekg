// The picture of the drawing. The drawing itself is drawn once with the pixels of the picture, read, and drawn as it was,
// all before the browser shows anything: a second one would ask for one more WebGL context, of which a page has few, and
// for the whole graph on the graphics card twice.
import { DEV } from "esm-env";
import type { Places } from "./layout/place.ts";
import { lowering, type Drawn } from "./picture-scale.js";
import type { PictureOptions } from "./types.ts";

/** What of the drawing library it needs */
interface Seen {
  getContainer(): HTMLElement;
  getWebGLContext(): WebGL2RenderingContext | null;
  resize(force: boolean): unknown;
  refresh(only?: { partialGraph: object; skipIndexation: true }): unknown;
}

const REASONS = {
  scale: "The scale of a picture is to be a number above 0.",
  hidden: "The graph has no size on the page, so there is no picture of it.",
  large: "The picture is too large for this browser or its graphics card.",
  lost: "The browser has taken the drawing away for now, so there is no picture of it.",
};

const refuse = (why: keyof typeof REASONS): never => {
  throw new Error(REASONS[why]);
};

// The library asks the window each time it draws
function withRatio<Answer>(ratio: number, act: () => Answer): Answer {
  const own = Object.getOwnPropertyDescriptor(window, "devicePixelRatio")!;
  Object.defineProperty(window, "devicePixelRatio", {
    value: ratio,
    configurable: true,
  });
  try {
    return act();
  } finally {
    Object.defineProperty(window, "devicePixelRatio", own);
  }
}

// A canvas that is larger than the browser can make stays empty, or cannot be read
function takesPaint(context: CanvasRenderingContext2D): boolean {
  const { width, height } = context.canvas;
  context.fillRect(width - 1, height - 1, 1, 1);
  try {
    return context.getImageData(width - 1, height - 1, 1, 1).data[3] > 0;
  } catch {
    return false;
  }
}

// None where it is too large
function canvasOf(
  width: number,
  height: number,
): CanvasRenderingContext2D | undefined {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  const context = canvas.getContext("2d");
  if (context && takesPaint(context)) {
    context.clearRect(0, 0, width, height);
    return context;
  }
  // Its memory, which the next one may need
  Object.assign(canvas, { width: 0, height: 0 });
  return undefined;
}

// WebGL draws into less than it was asked for where that is too large, without a word: which share of it
function drawnOf(gl: WebGL2RenderingContext): number {
  const { drawingBufferWidth, drawingBufferHeight, canvas } = gl;
  const isWhole =
    drawingBufferWidth === canvas.width &&
    drawingBufferHeight === canvas.height;
  return isWhole
    ? 1
    : Math.min(
        drawingBufferWidth / canvas.width,
        drawingBufferHeight / canvas.height,
      );
}

const isScale = (scale: number) => scale > 0 && scale < Infinity;

function usable(sigma: Seen, scale: number): WebGL2RenderingContext {
  const { offsetWidth, offsetHeight } = sigma.getContainer();
  if (!isScale(scale)) refuse("scale");
  if (offsetWidth * offsetHeight === 0) refuse("hidden");
  const gl = sigma.getWebGLContext();
  // Before the drawing itself hears of it
  return gl?.isContextLost() === false ? gl : refuse("lost");
}

// Chromium was asked for a picture and no bytes of it ever came, about once in some thousand (December 2026). Which step is
// silent, writing or reading, is not known: this is for the first. A picture of 24 million pixels took 3.4 seconds on a very
// loaded machine, and one that is only slow must not be stopped
const PATIENCE = 10_000;
const USUAL = 24_000_000;
const patienceFor = ({ width, height }: HTMLCanvasElement) =>
  PATIENCE * Math.max(1, (width * height) / USUAL);

const BASE = ";base64,";
// The same picture, but the page stands still until it is written
function atOnce(canvas: HTMLCanvasElement): Blob {
  const url = canvas.toDataURL();
  const from = url.indexOf(BASE);
  if (from < 0) return refuse("large");
  const text = atob(url.slice(from + BASE.length));
  // `from` would make a list of all letters first, which takes gigabytes for a large picture
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return new Blob([bytes], { type: "image/png" });
}

function encoded(picture: Drawn): Promise<Blob> {
  if (typeof picture === "number") return refuse("large");
  const { canvas } = picture;
  return new Promise<Blob>((done, fail) => {
    const clock = setTimeout(() => {
      if (DEV)
        console.warn(
          "SvelteKG: the browser has not answered with the picture for a long time, so it is written another way.",
        );
      done(Promise.resolve().then(() => atOnce(canvas)));
    }, patienceFor(canvas));
    canvas.toBlob((blob) => {
      clearTimeout(clock);
      if (blob) done(blob);
      else fail(new Error(REASONS.large));
    });
  });
}

const sidesAt = (
  { offsetWidth, offsetHeight }: HTMLElement,
  scale: number,
): [width: number, height: number] => [
  Math.max(1, Math.round(offsetWidth * scale)),
  Math.max(1, Math.round(offsetHeight * scale)),
];

function redraw(sigma: Seen): void {
  sigma.resize(true);
  sigma.refresh();
}

// Or which share of that scale may be possible
function draw(
  sigma: Seen,
  gl: WebGL2RenderingContext,
  scale: number,
  surface: boolean,
): Drawn {
  const container = sigma.getContainer();
  const [width, height] = sidesAt(container, scale);
  const picture = canvasOf(width, height);
  if (!picture) return 1;
  redraw(sigma);
  const drawn = drawnOf(gl);
  if (drawn !== 1) return drawn;
  if (surface) {
    picture.fillStyle = getComputedStyle(container).backgroundColor;
    picture.fillRect(0, 0, width, height);
  }
  for (const canvas of container.querySelectorAll("canvas"))
    picture.drawImage(canvas, 0, 0, width, height);
  return picture;
}

type Show = (places: Places) => () => void;

/**
 * `glimpse` shows the whole of the places until what it returns is called, and `full` does so in the size that the graph
 * has by itself, if it has one
 */
export function pictures(
  sigma: Seen,
  glimpse: Show,
  full: (places: Places) => ReturnType<Show> | undefined = () => undefined,
) {
  let isTaking = false;
  const lowered = lowering();
  const asAsked: typeof lowered = (_gl, _element, scale, at) => at(scale);
  const show = (places: Places, whole: boolean) => {
    if (!whole) return { back: () => undefined, drawn: asAsked };
    const back = full(places);
    return back
      ? { back, drawn: lowered }
      : { back: glimpse(places), drawn: asAsked };
  };
  return {
    /** Hands on what is called after each time the graph is drawn, but not for a picture */
    quiet: (listener: () => void) => () => {
      if (!isTaking) listener();
    },
    async take(
      this: void,
      places: Places,
      { whole = false, scale = 2, surface = true }: PictureOptions,
    ): Promise<Blob> {
      const gl = usable(sigma, scale);
      // Has the library ask the graphics card now what is under the pointer: it asks one thing at a time, and would else
      // take what is there in the picture for what is there in the view. It also draws what has yet to be, as another font
      sigma.refresh({ partialGraph: {}, skipIndexation: true });
      const at = (now: number) =>
        withRatio(now, () => draw(sigma, gl, now, surface));
      let back: (() => void) | undefined;
      isTaking = true;
      try {
        const shown = show(places, whole);
        back = shown.back;
        // Not awaited: it is a copy, and the view is given back while that is being written
        return encoded(shown.drawn(gl, sigma.getContainer(), scale, at));
      } finally {
        back?.();
        isTaking = false;
        redraw(sigma);
      }
    },
  };
}
