// What the browser specs share: reading the drawing's pixels, the page's errors and policy violations.
import { expect, type Locator, type Page } from "@playwright/test";

export type Rgb = readonly [number, number, number];

// A picture's pixels. It is decoded in the page from its bytes, which loads no URL, so the policy has no say in it. The
// pixels come back as one string: as an array of numbers they take so long that a poll runs out of time on a loaded
// machine.
export async function decode(page: Page, png: string) {
  const { width, height, base64 } = await page.evaluate(async (source) => {
    const bytes = Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes]));
    const { width, height } = image;
    const context = new OffscreenCanvas(width, height).getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    let binary = "";
    for (let i = 0; i < data.length; i += 0x8000)
      binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
    return { width, height, base64: btoa(binary) };
  }, png);
  return { width, height, data: Buffer.from(base64, "base64") };
}

export type Pixels = Awaited<ReturnType<typeof decode>>;

// The drawing's screenshot as pixels, one per CSS pixel, or as many as the screen has
export async function pixels(
  drawing: Locator,
  scale: "css" | "device" = "css",
): Promise<Pixels> {
  const png = await drawing.screenshot({ scale });
  return decode(drawing.page(), png.toString("base64"));
}

// The share of what is drawn that is another in the two: 0 where they are the same, over 1 where nothing is
export function unlike(a: Pixels, b: Pixels): number {
  if (a.width !== b.width || a.height !== b.height) return Infinity;
  let [differs, drawn] = [0, 0];
  for (let i = 0; i < b.data.length; i += 1) {
    differs += Math.abs(a.data[i] - b.data[i]);
    // The first pixel is the surface's
    drawn += Math.abs(b.data[i] - b.data[i % 4]);
  }
  return differs / drawn;
}

// Without its outermost pixels: at a fractional position the screenshot takes in the page beside the drawing
const EDGE = 3;

// `edge`: how many of the outermost pixels are left out of a search
export const picture = async (drawing: Locator, edge = EDGE) =>
  search(await pixels(drawing), edge);

export function search({ width, height, data }: Pixels, edge = EDGE) {
  const at = (x: number, y: number): Rgb => {
    const i = (Math.round(y) * width + Math.round(x)) * 4;
    return [data[i], data[i + 1], data[i + 2]] as Rgb;
  };
  // Every inner pixel that passes, and the box around them
  const find = (passes: (colour: Rgb) => boolean) => {
    let count = 0;
    let left = width;
    let top = height;
    let right = -1;
    let bottom = -1;
    for (let y = edge; y < height - edge; y += 1)
      for (let x = edge; x < width - edge; x += 1) {
        if (!passes(at(x, y))) continue;
        count += 1;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    const box = {
      left,
      top,
      width: right - left + 1,
      height: bottom - top + 1,
    };
    return { count, ...box };
  };
  return { width, height, at, find };
}

export type Picture = Awaited<ReturnType<typeof picture>>;

// Close enough for antialiasing and a software GL
export const like =
  (wanted: Rgb) =>
  (colour: Rgb): boolean =>
    colour.every((value, i) => Math.abs(value - wanted[i]) <= 24);

// A node without a style of its own, as these pages draw it
export const NODE: Rgb = [37, 99, 235];

// Around the middle: a node shown whole is beside it where its label takes room at its other side
const NEAR_MIDDLE = 24;

// Whether the node, of a page with one, or anything near the middle, and anything at all, differs from the corner
export async function look(drawing: Locator) {
  const { width, height, at, find } = await picture(drawing);
  const corner = String(at(EDGE, EDGE));
  const differs = (colour: Rgb) => String(colour) !== corner;
  const row = Array.from({ length: 2 * NEAR_MIDDLE }, (_, i) =>
    at(width / 2 - NEAR_MIDDLE + i, height / 2),
  );
  const node = find(like(NODE));
  const off = [
    node.left + node.width / 2 - width / 2,
    node.top + node.height / 2 - height / 2,
  ];
  return {
    middle: node.count > 0 && off.every((by) => Math.abs(by) <= NEAR_MIDDLE),
    // The node or its name: a long one holds the node well beside the middle
    across: row.some(differs),
    anywhere: find(differs).count > 0,
  };
}

// The policy violations (public/csp-listener.js) and the errors the page logged or threw
export function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    // WebKit refuses the style Playwright puts in the page for each screenshot. The policy itself is checked from
    // the violations, before the first screenshot.
    if (message.text().startsWith("Refused to apply a stylesheet")) return;
    if (message.type() === "error") errors.push(message.text());
  });
  const violations = () =>
    page.evaluate(() => (window as unknown as { __csp: unknown[] }).__csp);
  return { errors, violations };
}

// The page's browser has no WebGL2: called before the page is opened
export const withoutWebGL2 = (page: Page) =>
  page.addInitScript(() => {
    Reflect.deleteProperty(window, "WebGL2RenderingContext");
  });

// The page's browser draws WebGL only in software, and says so to who asks: called before the page is opened.
// Playwright's Chromium does not say it by itself
export const withSoftwareWebGL2 = (page: Page) =>
  page.addInitScript(() => {
    const { prototype } = HTMLCanvasElement;
    const given = Reflect.get(prototype, "getContext");
    prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      attributes?: WebGLContextAttributes,
    ) {
      return attributes?.failIfMajorPerformanceCaveat
        ? null
        : Reflect.apply(given, this, [type, attributes]);
    } as typeof prototype.getContext;
  });

type Prepare = (page: Page) => Promise<unknown>;

// Why the graph is drawn without animation, and what makes a page so before it is opened
export const STILL: readonly (readonly [string, Prepare])[] = [
  [
    "prefers-reduced-motion reduce",
    (page) => page.emulateMedia({ reducedMotion: "reduce" }),
  ],
  ["WebGL2 in software only", withSoftwareWebGL2],
];

// As well as where it is animated; whether what moves is at its end on the next frames
export const MOTION: readonly (readonly [string, Prepare, boolean])[] = [
  ...STILL.map(([why, prepare]) => [why, prepare, true] as const),
  [
    "prefers-reduced-motion no-preference",
    (page) => page.emulateMedia({ reducedMotion: "no-preference" }),
    false,
  ],
];

// Two frames: what the page had queued has run
export const settle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );

export const clicks = (page: Page) =>
  page.getByRole("list", { name: "Clicks" }).getByRole("listitem");

// What `read` answers once two frames change it no more, as after a drag, which a view glides on from
export async function atRest<T>(page: Page, read: () => Promise<T>) {
  let last = await read();
  await expect
    .poll(async () => {
      await settle(page);
      const before = last;
      last = await read();
      return JSON.stringify(last) === JSON.stringify(before);
    })
    .toBe(true);
  return last;
}

export type Spot = { x: number; y: number };

// The middle of each node's box in the drawing's pixels, each node found by its own colour; a node that is not in view
// has none
export async function spots<Id extends string>(
  drawing: Locator,
  colours: Record<Id, Rgb>,
  ids: readonly Id[],
) {
  return spotsIn(await picture(drawing), colours, ids);
}

export function spotsIn<Id extends string>(
  shown: Picture,
  colours: Record<Id, Rgb>,
  ids: readonly Id[],
) {
  const found: Partial<Record<Id, Spot>> = {};
  for (const id of ids) {
    const box = shown.find(like(colours[id]));
    if (box.count > 0)
      found[id] = {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
      };
  }
  return found;
}

// Presses the pointer at a point of the drawing, by default in its empty corner, moves it by `by` and lets go
export async function drag(
  page: Page,
  drawing: Locator,
  by: Spot,
  from: Spot = { x: 20, y: 20 },
  // Before the button is let go: a view that still moves then goes on by itself, as far as the machine is fast
  rest: () => Promise<void> = () => Promise.resolve(),
) {
  const box = (await drawing.boundingBox())!;
  const x = box.x + from.x;
  const y = box.y + from.y;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // The drawing library starts a drag where the first movement ends, so that one is small, as a hand's is
  await page.mouse.move(x + Math.sign(by.x), y + Math.sign(by.y));
  await page.mouse.move(x + by.x, y + by.y, { steps: 10 });
  await rest();
  await page.mouse.up();
}

// Twice across most of the width: every node leaves the view
export async function panAway(
  page: Page,
  drawing: Locator,
  inView: () => Promise<object>,
) {
  const { width } = (await drawing.boundingBox())!;
  await drag(page, drawing, { x: width - 40, y: 0 });
  await drag(page, drawing, { x: width - 40, y: 0 });
  await expect.poll(inView).toEqual({});
}

// WCAG's relative luminance, with the 0.05 its contrast ratio adds
function luminance(colour: Rgb) {
  const [r, g, b] = colour.map((value) =>
    value / 255 <= 0.04045
      ? value / 255 / 12.92
      : ((value / 255 + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
}

export const contrast = (a: Rgb, b: Rgb) =>
  Math.max(luminance(a), luminance(b)) / Math.min(luminance(a), luminance(b));

// Of an element's picture: whether most of it is light or dark, and how many pixels stand out against that with the
// contrast WCAG asks of what is not text (3:1)
export async function inked(element: Locator) {
  const shown = await picture(element);
  const seen = new Map<string, number>();
  const all: Rgb[] = [];
  for (let y = 3; y < shown.height - 3; y += 1)
    for (let x = 3; x < shown.width - 3; x += 1) {
      const colour = shown.at(x, y);
      all.push(colour);
      seen.set(String(colour), (seen.get(String(colour)) ?? 0) + 1);
    }
  const [ground] = [...seen].sort((a, b) => b[1] - a[1])[0];
  const under = ground.split(",").map(Number) as unknown as Rgb;
  return {
    ground: luminance(under) > 0.4 ? "light" : "dark",
    standingOut: all.filter((colour) => contrast(colour, under) >= 3).length,
  };
}

interface Frames {
  holdFrames(): Promise<void>;
  releaseFrames(): void;
  stepFrames(count: number): Promise<void>;
}

// Run in the page before it opens. Its clock gains some milliseconds at every look at it, so that a frame takes two
// steps of a layout, and its frames can be held back, from the start if `hold`
export function slowClockAndFrames(hold = false) {
  const now = performance.now.bind(performance);
  let gained = 0;
  performance.now = () => now() + (gained += 4);
  const request = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  let held: Map<number, FrameRequestCallback> | undefined = hold
    ? new Map()
    : undefined;
  let last = 0;
  window.requestAnimationFrame = (callback) => {
    if (!held) return request(callback);
    held.set((last -= 1), callback);
    return last;
  };
  window.cancelAnimationFrame = (id) => {
    if (id < 0) held?.delete(id);
    else cancel(id);
  };
  Object.assign(window, {
    holdFrames: () =>
      new Promise<void>((done) => {
        held = new Map();
        // Those asked for before still run
        request(() => request(() => done()));
      }),
    // Lets the frames that are held run, so many rounds of them, and holds on
    stepFrames: async (count: number) => {
      for (let round = 0; round < count; round += 1) {
        const waiting = [...(held?.values() ?? [])];
        held?.clear();
        waiting.forEach((callback) => request(callback));
        await new Promise((done) => request(() => request(done)));
      }
    },
    releaseFrames: () => {
      const waiting = held;
      held = undefined;
      waiting?.forEach((callback) => request(callback));
    },
  });
}

export const hold = (page: Page) =>
  page.evaluate(() => (window as unknown as Frames).holdFrames());
export const release = (page: Page) =>
  page.evaluate(() => (window as unknown as Frames).releaseFrames());
export const frames = (page: Page, count: number) =>
  page.evaluate((n) => (window as unknown as Frames).stepFrames(n), count);
