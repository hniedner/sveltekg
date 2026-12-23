// What is on the canvas that a picture is made of: how large it is, its ground and the drawing on it. The browser's
// canvas is a fake that knows which pixels were filled last. What is in a picture: site/browser/png.spec.ts
import { afterEach, expect, test, vi } from "vitest";
import { pictures } from "./picture.ts";

const PLACES = new Map([["a", { x: 0, y: 0 }]]);
const SIDES = { offsetWidth: 100, offsetHeight: 50 };
const SURFACE = "rgb(255, 238, 204)";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Rect = [x: number, y: number, width: number, height: number];

// As a browser's: a pixel beyond the canvas is never filled
class FakeContext {
  fillStyle = "black";
  readonly drawn: string[] = [];
  readonly #filled: [Rect, string | undefined][] = [];
  readonly canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }
  fillRect(...rect: Rect): void {
    this.#filled.push([rect, this.fillStyle]);
  }
  clearRect(...rect: Rect): void {
    this.#filled.push([rect, undefined]);
  }
  drawImage(from: HTMLCanvasElement, ...[x, y, width, height]: Rect): void {
    this.drawn.push(
      `${from.width} by ${from.height} at ${x} ${y} on ${width} by ${height}`,
    );
  }
  at(x: number, y: number): string | undefined {
    if (x >= this.canvas.width || y >= this.canvas.height) return undefined;
    return this.#filled.findLast(
      ([[left, top, width, height]]) =>
        x >= left && x < left + width && y >= top && y < top + height,
    )?.[1];
  }
  getImageData(x: number, y: number) {
    return { data: [0, 0, 0, this.at(x, y) === undefined ? 0 : 255] };
  }
}

/** A drawing library whose canvas follows only a forced resize, as sigma's does. `most` of its pixels are drawn a side */
function library({ most = [Infinity, Infinity], hasContext = true } = {}) {
  vi.stubGlobal("devicePixelRatio", 1);
  const contexts = new Map<HTMLCanvasElement, FakeContext>();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    function (this: HTMLCanvasElement, type: string) {
      if (type !== "2d") return null;
      contexts.set(this, contexts.get(this) ?? new FakeContext(this));
      return contexts.get(this) as unknown as WebGL2RenderingContext;
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (
    this: HTMLCanvasElement,
    done,
  ) {
    const { width, height } = this;
    const context = contexts.get(this)!;
    const ground = [context.at(0, 0), context.at(width - 1, height - 1)];
    const { drawn } = context;
    done(new Blob([JSON.stringify({ width, height, ground, drawn })]));
  });
  const container = document.body.appendChild(document.createElement("div"));
  container.style.backgroundColor = SURFACE;
  for (const [side, value] of Object.entries(SIDES))
    Object.defineProperty(container, side, { value });
  const canvas = container.appendChild(document.createElement("canvas"));
  const gl = {
    canvas,
    isContextLost: () => false,
    get drawingBufferWidth() {
      return Math.min(most[0], canvas.width);
    },
    get drawingBufferHeight() {
      return Math.min(most[1], canvas.height);
    },
  } as unknown as WebGL2RenderingContext;
  const glimpse = vi.fn(() => () => undefined);
  const { take } = pictures(
    {
      getContainer: () => container,
      getWebGLContext: () => (hasContext ? gl : null),
      resize(force) {
        if (!force) return;
        canvas.width = SIDES.offsetWidth * window.devicePixelRatio;
        canvas.height = SIDES.offsetHeight * window.devicePixelRatio;
      },
      refresh: () => undefined,
    },
    glimpse,
  );
  return { take, glimpse };
}

test("without options a picture has twice the page's pixels, the drawing's surface and what is in view", async () => {
  const { take, glimpse } = library();
  const picture = await take(PLACES, {});
  expect(JSON.parse(await picture.text())).toEqual({
    width: 200,
    height: 100,
    ground: [SURFACE, SURFACE],
    drawn: ["200 by 100 at 0 0 on 200 by 100"],
  });
  expect(glimpse).not.toHaveBeenCalled();
});

test("without the surface a picture has no ground, in any of its corners", async () => {
  const picture = await library().take(PLACES, { surface: false });
  expect(JSON.parse(await picture.text())).toMatchObject({
    ground: [null, null],
    drawn: [expect.any(String)],
  });
});

test("a picture at a very small scale still has a pixel", async () => {
  const picture = await library().take(PLACES, { scale: 0.001 });
  expect(JSON.parse(await picture.text())).toMatchObject({
    width: 1,
    height: 1,
  });
});

test.each([
  ["a scale without an end", {}, Infinity, /^The scale/],
  ["a scale below nothing", {}, -1, /^The scale/],
  ["a drawing without a context", { hasContext: false }, 1, /^The browser/],
  ["one drawn less wide", { most: [90, Infinity] }, 1, /too large/],
  ["one drawn less high", { most: [Infinity, 40] }, 1, /too large/],
])("%s has no picture", async (_, faults, scale, why) => {
  await expect(library(faults).take(PLACES, { scale })).rejects.toThrow(why);
});
