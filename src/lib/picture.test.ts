// Why there can be no picture, and that the drawing is left as it was: the browser's canvas is a fake that answers as
// asked for. What is in a picture: site/browser/png.spec.ts
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { pictures } from "./picture.ts";

const PLACES = new Map([["a", { x: 0, y: 0 }]]);
const picture = new Blob(["picture"], { type: "image/png" });

interface Faults {
  size?: number;
  isLost?: boolean;
  /** Of the drawing's buffer, instead of what is asked for */
  buffer?: number;
  /** What the browser answers for the last pixel of a canvas */
  last?: () => number;
  blob?: Blob | null;
}

beforeEach(() => {
  vi.stubGlobal("devicePixelRatio", 1.5);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stage({
  size = 100,
  isLost = false,
  buffer,
  last = () => 255,
  blob = picture,
}: Faults = {}) {
  const container = document.createElement("div");
  for (const side of ["offsetWidth", "offsetHeight"])
    Object.defineProperty(container, side, { value: size });
  const drawn: string[] = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    function (this: HTMLCanvasElement) {
      return {
        canvas: this,
        fillRect: () => undefined,
        clearRect: () => undefined,
        getImageData: () => ({ data: [0, 0, 0, last()] }),
      } as unknown as WebGL2RenderingContext;
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
    done(blob),
  );
  let isWhole = false;
  let listener = () => {};
  const side = () => size * window.devicePixelRatio;
  const { take, quiet } = pictures(
    {
      getContainer: () => container,
      getWebGLContext: () =>
        ({
          isContextLost: () => isLost,
          canvas: { width: side(), height: side() },
          drawingBufferWidth: buffer ?? side(),
          drawingBufferHeight: buffer ?? side(),
        }) as unknown as WebGL2RenderingContext,
      resize: () => undefined,
      refresh: (only) => {
        const what = isWhole ? "whole" : "view";
        drawn.push(only ? "before" : `${what} ${window.devicePixelRatio}`);
        listener();
      },
    },
    () => {
      isWhole = true;
      return () => {
        isWhole = false;
      };
    },
  );
  const told = vi.fn();
  listener = quiet(told);
  return { take, drawn, told };
}

test("the whole graph is drawn at the picture's scale and then the view as before, and only the picture is not told of", async () => {
  const { take, drawn, told } = stage();
  expect(await take(PLACES, { whole: true, scale: 3 })).toBe(picture);
  expect(drawn).toEqual(["before", "whole 3", "view 1.5"]);
  expect(told).toHaveBeenCalledTimes(2);
});

test.each<[string, Faults, number, RegExp]>([
  ["a scale of nothing", {}, 0, /^The scale/],
  ["a drawing that is hidden", { size: 0 }, 1, /no size/],
  ["one that is taken away", { isLost: true }, 1, /^The browser/],
  ["a canvas that stays empty", { last: () => 0 }, 1, /too large/],
  [
    "a canvas that cannot be read",
    {
      last: () => {
        throw new Error("no memory");
      },
    },
    1,
    /too large/,
  ],
  ["a picture that cannot be written", { blob: null }, 1, /too large/],
])("%s has no picture", async (_, faults, scale, why) => {
  await expect(stage(faults).take(PLACES, { scale })).rejects.toThrow(why);
  expect(window.devicePixelRatio).toBe(1.5);
});

test("where the graphics card draws into less than it was asked for there is none, and the view is as before", async () => {
  const { take, drawn, told } = stage({ buffer: 90 });
  await expect(take(PLACES, { whole: true })).rejects.toThrow(/too large/);
  expect(drawn).toEqual(["before", "whole 2", "view 1.5"]);
  expect(told).toHaveBeenCalledTimes(2);
});
