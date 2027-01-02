// What is on the canvas that a picture is made of: how large it is, its ground and the drawing on it. The browser's
// canvas is a fake that knows which pixels were filled last. What is in a picture: site/browser/png.spec.ts
import { afterEach, expect, test, vi } from "vitest";
import { buttonsOver, coversOf } from "./covers.ts";
import { atFullSize } from "./picture-size.ts";
import { pictures } from "./picture.ts";
import type { End } from "./room.ts";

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
  readonly #area: number;
  constructor(canvas: HTMLCanvasElement, area: number) {
    [this.canvas, this.#area] = [canvas, area];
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
    if (this.canvas.width * this.canvas.height > this.#area) return undefined;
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

interface Faults {
  most?: number[];
  hasContext?: boolean;
  /** The longest side that the graphics card says it can draw */
  card?: number;
  /** So many pixels the browser's canvas takes */
  area?: number;
  /** The card loses its context where it is to draw more pixels than that */
  loses?: number;
  /** The graph's own size, if it has a box */
  box?: { x: [number, number]; y: [number, number] };
  names?: () => End[];
}

/** A drawing library whose canvas follows only a forced resize, as sigma's does. `most` of its pixels are drawn a side */
function library({
  most = [Infinity, Infinity],
  hasContext = true,
  card = Infinity,
  area = Infinity,
  loses = Infinity,
  box,
  names = () => [],
}: Faults = {}) {
  vi.stubGlobal("devicePixelRatio", 1);
  const contexts = new Map<HTMLCanvasElement, FakeContext>();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    function (this: HTMLCanvasElement, type: string) {
      if (type !== "2d") return null;
      contexts.set(this, contexts.get(this) ?? new FakeContext(this, area));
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
  const stage = document.body.appendChild(document.createElement("div"));
  stage.className = "skg-stage";
  stage.append(document.createElement("div"));
  stage.firstElementChild!.className = "skg-controls";
  const container = stage.appendChild(document.createElement("div"));
  container.style.backgroundColor = SURFACE;
  for (const [side, value] of Object.entries(SIDES))
    vi.spyOn(
      HTMLElement.prototype,
      side as "offsetWidth",
      "get",
    ).mockReturnValue(value);
  const canvas = container.appendChild(document.createElement("canvas"));
  let isLost = false;
  const gl = {
    canvas,
    ...{ MAX_RENDERBUFFER_SIZE: 1, MAX_VIEWPORT_DIMS: 2 },
    getParameter: (name: number) => (name === 1 ? card : [card, card]),
    isContextLost: () => isLost,
    get drawingBufferWidth() {
      return Math.min(most[0], canvas.width);
    },
    get drawingBufferHeight() {
      return Math.min(most[1], canvas.height);
    },
  } as unknown as WebGL2RenderingContext;
  const heard: string[] = [];
  const sides = () => `${container.offsetWidth} by ${container.offsetHeight}`;
  const glimpse = vi.fn(() => () => undefined);
  const sigma = {
    getContainer: () => container,
    getWebGLContext: () => (hasContext ? gl : null),
    // The pixels of its canvas each time
    sized: [] as number[],
    resize(force: boolean) {
      if (!force) return;
      canvas.width = container.offsetWidth * window.devicePixelRatio;
      canvas.height = container.offsetHeight * window.devicePixelRatio;
      sigma.sized.push(canvas.width * canvas.height);
      isLost ||= canvas.width * canvas.height > loses;
    },
    refresh: vi.fn(() => undefined),
  };
  const full = atFullSize(
    sigma,
    { isScaled: () => box !== undefined, bounds: () => box! },
    () => {
      const covers = [buttonsOver(container), ...coversOf(container)];
      heard.push(`whole in ${sides()} under ${covers.filter(Boolean).length}`);
      return () => heard.push("as before");
    },
    names,
    () => heard.push(`looks for ${sides()}`),
  );
  const { take, quiet } = pictures(sigma, glimpse, full);
  sigma.resize(true);
  const now = () => [
    sides(),
    canvas.width,
    canvas.height,
    buttonsOver(container),
  ];
  const held = () =>
    [...contexts.keys()].map(({ width, height }) => width * height);
  return { take, quiet, glimpse, sigma, heard, now, container, held };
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

// A graph of boxes, which is as large as it is at 1:1
const TALL = { x: [-100, 100], y: [-3000, 0] } satisfies Faults["box"];
const shown = async (picture: Promise<Blob>) =>
  JSON.parse(await (await picture).text()) as Record<string, unknown>;

test("the whole of a graph of boxes is as large as at 1:1 with what stays free around it, twice that in pixels", async () => {
  const { take, glimpse, heard } = library({ box: TALL });
  expect(await shown(take(PLACES, { whole: true }))).toMatchObject({
    ...{ width: 520, height: 6120 },
    drawn: ["520 by 6120 at 0 0 on 520 by 6120"],
  });
  expect(glimpse).not.toHaveBeenCalled();
  // First to ask for its names. Nothing lies over it, and the lines look as they do in that size, and then as they did
  expect(heard).toEqual([
    "whole in 260 by 3060 under 0",
    "as before",
    "whole in 260 by 3060 under 0",
    "looks for 260 by 3060",
    "as before",
    "looks for 100 by 50",
  ]);
});

test("a graph of boxes that is smaller than the drawing has a smaller picture", async () => {
  const { take } = library({ box: { x: [0, 20.5], y: [0, 10] } });
  const picture = await shown(take(PLACES, { whole: true, scale: 1 }));
  expect(picture).toMatchObject({ width: 81, height: 70 });
});

test("the picture has room for a name that reaches further than what stays free", async () => {
  const name = { x: 100, y: 0, right: 90, left: 0, up: 5, down: 5, from: 0 };
  const far = { ...name, right: 900, from: 1.5 };
  const { take, heard } = library({ box: TALL, names: () => [name, far] });
  const picture = await shown(take(PLACES, { whole: true, scale: 1 }));
  expect(picture).toMatchObject({ width: 30 + 200 + 90 + 8, height: 3060 });
  expect(heard.filter((it) => it === "as before")).toHaveLength(2);
});

test.each<[string, Faults, { whole?: boolean }]>([
  ["what is in view of a graph of boxes", { box: TALL }, {}],
  ["the whole of a graph without a box", {}, { whole: true }],
])("a picture of %s is as large as the drawing", async (_, graph, options) => {
  const { take, heard } = library(graph);
  expect(await shown(take(PLACES, options))).toMatchObject({
    ...{ width: 200, height: 100 },
  });
  expect(heard).toEqual([]);
});

test.each<[string, Faults, number, [number, number]]>([
  ["the card's longest side", { card: 4590 }, 2, [390, 4590]],
  ["what the card draws", { most: [Infinity, 4590] }, 2, [390, 4590]],
  ["a size that no browser is known for", { area: 300_000 }, 2, [130, 1530]],
  ["a card that draws little", { card: 306 }, 2, [26, 306]],
])(
  "where the whole is more than can be made it is made smaller, by %s, and that is said once",
  async (_, limits, scale, [width, height]) => {
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    const { take, now } = library({ box: TALL, ...limits });
    const before = now();
    for (let i = 0; i < 2; i += 1)
      expect(await shown(take(PLACES, { whole: true, scale }))).toMatchObject({
        ...{ width, height },
      });
    expect(warn.mock.calls).toEqual([
      [
        expect.stringMatching(
          /^SvelteKG: .*scale 2.*scale (1\.5|0\.5|0\.1)\.$/,
        ),
      ],
    ]);
    expect(now()).toEqual(before);
  },
);

test("of a canvas that takes as much as an iPhone's the picture fills nearly all", async () => {
  vi.spyOn(console, "warn").mockReturnValue();
  const box: Faults["box"] = { x: [0, 1094], y: [0, 6240] };
  const { take } = library({ box, area: 2 ** 24 });
  const picture = await shown(take(PLACES, { whole: true }));
  const pixels = Number(picture.width) * Number(picture.height);
  expect(pixels).toBeLessThanOrEqual(2 ** 24);
  expect(pixels).toBeGreaterThan(0.99 * 2 ** 24);
});

test.each<[string, Faults]>([
  ["the canvas", { area: 0 }],
  ["the card", { most: [0, 0] }],
])(
  "where %s can make no picture at any scale it is refused, and all is as before",
  async (_, limits) => {
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    const { take, now } = library({ box: TALL, ...limits });
    const before = now();
    await expect(take(PLACES, { whole: true })).rejects.toThrow(/too large/);
    expect(now()).toEqual(before);
    expect(warn).not.toHaveBeenCalled();
  },
);

test.each([
  ["before it has begun", 1],
  ["in the other size", 2],
])(
  "where the drawing fails %s all is put back, and a listener hears of no other size",
  async (_, step) => {
    const { take, now, quiet, sigma, heard, container } = library({
      box: TALL,
    });
    const before = now();
    const sizes: unknown[] = [];
    const hear = quiet(() => sizes.push(now()[0]));
    sigma.refresh.mockImplementation(() => {
      hear();
      if (sigma.refresh.mock.calls.length === step)
        throw new Error("no memory");
      return undefined;
    });
    await expect(take(PLACES, { whole: true })).rejects.toThrow("no memory");
    hear();
    expect([...new Set(sizes)]).toEqual(["100 by 50"]);
    expect(now()).toEqual(before);
    expect(container.getAttribute("style")).toMatch(
      /^background-color: [^;]+;$/,
    );
    expect(heard.at(-1) ?? "looks for 100 by 50").toBe("looks for 100 by 50");
  },
);

test("where the names of the whole cannot be chosen all is put back", async () => {
  const names = () => {
    throw new Error("no names");
  };
  const { take, now, heard } = library({ box: TALL, names });
  const before = now();
  await expect(take(PLACES, { whole: true })).rejects.toThrow("no names");
  expect(now()).toEqual(before);
  expect(heard.slice(-2)).toEqual(["as before", "looks for 100 by 50"]);
});

const HUGE = { x: [0, 6146], y: [0, 6044] } satisfies Faults["box"];

test("a picture of boxes has some 33 million pixels at most, and the drawing none more on the way there, on any screen", async () => {
  vi.spyOn(console, "warn").mockReturnValue();
  const { take, sigma } = library({ box: HUGE, loses: 2 ** 25 * 1.01 });
  vi.stubGlobal("devicePixelRatio", 3);
  const picture = await shown(take(PLACES, { whole: true }));
  const pixels = Number(picture.width) * Number(picture.height);
  expect(pixels).toBeGreaterThan(0.99 * 2 ** 25);
  expect(Math.max(...sigma.sized)).toBeLessThan(1.01 * 2 ** 25);
});

test("where the card loses its context for the size no other one is tried, and none is the picture", async () => {
  const { take, sigma, now } = library({ box: TALL, loses: 1_000_000 });
  const before = now();
  await expect(take(PLACES, { whole: true })).rejects.toThrow(/too large/);
  expect(sigma.sized.filter((pixels) => pixels > 1_000_000)).toHaveLength(1);
  expect(now()).toEqual(before);
});

test("a picture that the card draws less of keeps none of the browser's memory", async () => {
  vi.spyOn(console, "warn").mockReturnValue();
  const { take, held } = library({ box: TALL, most: [Infinity, 4590] });
  await take(PLACES, { whole: true });
  expect(held()).toEqual([0, 390 * 4590]);
});

test.each([
  ["the labels are", "as before"],
  ["the look of the lines is", "looks for 100 by 50"],
])(
  "where %s not put back for an error, all else is, and listeners hear again",
  async (_, step) => {
    const { take, now, quiet, heard } = library({ box: TALL });
    const before = now();
    const push = heard.push.bind(heard);
    vi.spyOn(heard, "push").mockImplementation((...what) => {
      if (what[0] === step) throw new Error("not put back");
      return push(...what);
    });
    await expect(take(PLACES, { whole: true })).rejects.toThrow("not put back");
    expect(now()).toEqual(before);
    const listener = vi.fn();
    quiet(listener)();
    expect(listener).toHaveBeenCalledOnce();
  },
);
