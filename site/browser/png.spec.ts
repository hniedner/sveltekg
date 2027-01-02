// The picture of the drawing that `toPng()` promises, against what a browser shows of the drawing itself: its bytes are
// decoded in the page, which loads no URL.
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";
import { FILL } from "./boxes.ts";
import {
  atRest,
  contrast,
  decode,
  drag,
  hold,
  like,
  picture,
  pixels,
  release,
  search,
  settle,
  slowClockAndFrames,
  spotsIn,
  unlike,
  watch,
  type Pixels,
  type Rgb,
  type Spot,
} from "./page.ts";

interface Options {
  whole?: boolean;
  scale?: number;
  surface?: boolean;
}
interface Told {
  type: string;
  base64: string;
}
type Answer = Told | { error: string };
interface InPage {
  graph: {
    fit(): void;
    flyTo(id: string): void;
    zoomIn(): void;
    zoomOut(): void;
    toPng?(options?: Options): Promise<Blob>;
  };
  early?: (Promise<Blob> | undefined)[];
  tell: (picture: Promise<Blob> | undefined) => Promise<Answer>;
  seen: { looks: string[]; count: number };
}

// Run in the page before it opens: what a picture that was asked for comes to
function telling() {
  Object.assign(window, {
    async tell(picture: Promise<Blob> | undefined): Promise<Answer> {
      if (!picture) return { error: "GraphView has no toPng()" };
      // One that never comes fails on what the test expects, not on the test's own time
      const never = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("no answer in 15 s")), 15_000),
      );
      try {
        const blob = await Promise.race([picture, never]);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 0x8000)
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return { type: blob.type, base64: btoa(binary) };
      } catch (error) {
        return {
          error:
            error instanceof Error
              ? error.message
              : `no Error: ${typeof error}`,
        };
      }
    },
  });
}

// The answers to calls that are made at once, in their order
const ask = (page: Page, ...calls: (Options | undefined)[]) =>
  page.evaluate((calls) => {
    const { graph, tell } = window as unknown as InPage;
    return Promise.all(calls.map((options) => tell(graph.toPng?.(options))));
  }, calls);

async function read(page: Page, answer: Answer): Promise<Pixels> {
  expect(answer).toEqual({ type: "image/png", base64: expect.any(String) });
  const { base64 } = answer as Told;
  // Whatever its Blob is called
  expect(atob(base64.slice(0, 8)).slice(1, 4)).toBe("PNG");
  return decode(page, base64);
}

async function take(page: Page, options?: Options) {
  const [answer] = await ask(page, options);
  return read(page, answer);
}

// What the answers say that are no refusal: an Error that says why, in one sentence
const unrefused = (answers: Answer[], why: RegExp) =>
  answers
    .map((answer) => ("error" in answer ? answer.error : "a picture"))
    .filter(
      (says) => !why.test(says) || !/^[A-Z](?:(?![.!?] ).){15,}$/.test(says),
    );

const COLOURS = {
  heart: [0, 0, 208],
  lung: [208, 0, 208],
  chest: [208, 0, 0],
  n0: [0, 0, 208],
  n12: [208, 0, 0],
  n24: [208, 0, 208],
  added: [0, 160, 160],
  n150: [0, 0, 208],
  n220: [0, 160, 0],
  n299: [208, 0, 208],
} satisfies Record<string, Rgb>;
type Id = keyof typeof COLOURS;
const LOOK: Id[] = ["heart", "lung", "chest"];
const CROWD: Id[] = ["n0", "n24"];
// Those that stay in view a step closer
const INNER: Id[] = ["n12", "n24"];
const TREE: Id[] = ["n150", "n220", "n299"];

const inPicture = (shown: Pixels, ids: Id[]) =>
  spotsIn(search(shown), COLOURS, ids);
const inView = async (drawing: Locator, ids: Id[]) =>
  spotsIn(await picture(drawing), COLOURS, ids);

// The nodes whose places in the two differ by more than 2 of the page's pixels. `times`: the picture's scale
type Spots = Partial<Record<Id, Spot>>;
const apart = (found: Spots, wanted: Spots, times = 1) =>
  (Object.keys({ ...found, ...wanted }) as Id[]).filter((id) => {
    const [a, b] = [found[id], wanted[id]];
    return !a || !b || Math.hypot(a.x / times - b.x, a.y / times - b.y) > 2;
  });

// The nodes in a picture that are not on the way from one screenshot to the next. While something glides the screen is a
// frame behind it, so a picture may be of either or of a moment between them
const astray = (found: Spots, from: Spots, to: Spots, times = 1) =>
  (Object.keys(from) as Id[]).filter((id) => {
    const [at, a, b] = [found[id], from[id], to[id]];
    if (!at || !a || !b) return true;
    const far = (it: Spot) =>
      Math.hypot(at.x / times - it.x, at.y / times - it.y);
    return far(a) + far(b) > Math.hypot(a.x - b.x, a.y - b.y) + 3;
  });

async function open(page: Page, query: string, ids: Id[]) {
  const { errors, violations } = watch(page);
  await page.addInitScript(telling);
  await page.goto(`/?case=png-${query}`);
  const drawing = page.getByRole("img", { name: /^Picture: / });
  await expect(drawing).toBeVisible();
  // Drawn, without a screenshot, which in WebKit raises a violation of its own
  await expect(drawing.locator("canvas").first()).toBeAttached();
  await settle(page);
  await expect.poll(violations).toEqual([]);
  const shows = () =>
    expect
      .poll(async () => Object.keys(await inView(drawing, ids)))
      .toEqual(ids);
  return { drawing, errors, violations, shows };
}

// Nothing glides: what is asked of the view is there with the next frame
const still = (page: Page) => page.emulateMedia({ reducedMotion: "reduce" });

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).dispatchEvent("click");

// Closer, and with the node in the middle
async function goTo(page: Page, drawing: Locator, id: Id, ids: Id[]) {
  const before = await inView(drawing, ids);
  await page.evaluate((id) => {
    const { graph } = window as unknown as InPage;
    graph.flyTo(id);
    graph.zoomIn();
  }, id);
  await expect
    .poll(async () => apart(await inView(drawing, ids), before))
    .not.toEqual([]);
  await atRest(page, () => inView(drawing, ids));
}

// WebKit's screen has two pixels to one if it is not told
test.use({ viewport: { width: 640, height: 620 }, deviceScaleFactor: 1 });

// The drawing on a screen that has so many pixels to one of the page
async function onScreen(browser: Browser, baseURL: string, ratio: number) {
  const context = await browser.newContext({
    baseURL,
    deviceScaleFactor: ratio,
    viewport: { width: 640, height: 620 },
  });
  const page = await context.newPage();
  const { drawing, shows } = await open(page, "look", LOOK);
  await shows();
  const shown = await pixels(drawing, "device");
  await context.close();
  return shown;
}

// Of each part that is drawn, some pixels in its own colour
const PARTS = {
  node: [0, 0, 208],
  border: [0, 160, 0],
  "border of the selected node": [0, 160, 160],
  edge: [153, 153, 153],
  "muted node": [229, 231, 235],
  label: [255, 102, 0],
} satisfies Record<string, Rgb>;
const partsOf = (shown: Pixels) =>
  Object.entries(PARTS)
    .filter(([, colour]) => search(shown).find(like(colour)).count > 20)
    .map(([name]) => name);

for (const [screen, options, ratio] of [
  [1, undefined, 2],
  [1, { scale: 3 }, 3],
  [2, { scale: 1 }, 1],
] as const)
  test.describe(`on a screen with ${screen} pixels to one of the page`, () => {
    test.use({ deviceScaleFactor: screen });

    test(`a picture with ${options ? `scale ${ratio}` : "no options"} is what a screen with ${ratio} pixels to one shows: nodes, borders, edges and labels`, async ({
      page,
      browser,
      baseURL,
    }) => {
      const wanted = await onScreen(browser, baseURL!, ratio);
      expect(partsOf(wanted)).toEqual(Object.keys(PARTS));
      const { errors, shows } = await open(page, "look", LOOK);
      await shows();
      const taken = await take(page, options);
      expect([taken.width, taken.height]).toEqual([598 * ratio, 384 * ratio]);
      expect(unlike(taken, wanted)).toBeLessThan(0.01);
      expect(errors).toEqual([]);
    });
  });

test("a picture loads no URL that the strict policy refuses", async ({
  page,
}) => {
  const { errors, violations } = await open(page, "look", LOOK);
  await take(page);
  await take(page, { whole: true });
  await settle(page);
  await expect.poll(violations).toEqual([]);
  expect(errors).toEqual([]);
});

const alphas = ({ data }: Pixels) => data.filter((_, i) => i % 4 === 3);

test("the picture's ground is the drawing's surface, or with surface false nothing, on which the rest is as before", async ({
  page,
}) => {
  const { drawing, shows } = await open(page, "look", LOOK);
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--skg-drawing", "#ffeecc"),
  );
  await shows();
  await expect
    .poll(async () => (await picture(drawing)).at(5, 5))
    .toEqual([255, 238, 204]);
  const filled = await take(page);
  expect([...filled.data.subarray(0, 4)]).toEqual([255, 238, 204, 255]);
  expect(Math.min(...new Set(alphas(filled)))).toBe(255);

  const clear = await take(page, { surface: false });
  expect(clear.data[3]).toBe(0);
  const { heart } = inPicture(clear, ["heart"]);
  const middle =
    4 * (Math.round(heart!.y) * clear.width + Math.round(heart!.x));
  // But for a step that a shader loses
  expect(clear.data[middle + 3]).toBeGreaterThan(250);
  // Laid over the surface, also where a pixel is drawn in part
  const laid = Buffer.from(clear.data);
  for (let i = 0; i < laid.length; i += 1) {
    const share = clear.data[i - (i % 4) + 3] / 255;
    laid[i] = Math.round(
      share * clear.data[i] + (1 - share) * filled.data[i % 4],
    );
    if (i % 4 === 3) laid[i] = 255;
  }
  expect(unlike({ ...clear, data: laid }, filled)).toBeLessThan(0.01);
});

// The ring and the buttons have colours that nothing else on the page has
const RING = like([0, 255, 255]);
const BUTTONS = like([255, 255, 0]);

test("neither the buttons nor the ring of the focus over the drawing are in its picture", async ({
  page,
}) => {
  await still(page);
  const { drawing, shows } = await open(page, "controls", LOOK);
  await page.evaluate(() => {
    const { style } = document.documentElement;
    style.setProperty("--skg-focus", "#00ffff");
    style.setProperty("--skg-focus-inner", "#00ffff");
    style.setProperty("--skg-surface", "#ffff00");
  });
  await shows();
  await page.getByRole("application").getByRole("button").focus();
  const over = ({ find }: ReturnType<typeof search>) =>
    [RING, BUTTONS].map((colour) => find(colour).count > 50);
  await expect
    .poll(async () => over(await picture(drawing)))
    .toEqual([true, true]);
  for (const whole of [false, true]) {
    const taken = search(await take(page, { whole }));
    expect(Object.keys(spotsIn(taken, COLOURS, LOOK))).toEqual(LOOK);
    expect([RING, BUTTONS].map((colour) => taken.find(colour).count)).toEqual([
      0, 0,
    ]);
  }
});

// The graph has grown beyond the view and the view is closer, where the nodes have their full size
test("a picture is of what is in view, and with whole of what fit() would show, which leaves the view as it is", async ({
  page,
}) => {
  await still(page);
  const { drawing, errors, shows } = await open(page, "crowd", CROWD);
  await shows();
  await press(page, "Grow");
  await expect(drawing).toHaveAccessibleName(/^Picture: 51 nodes/);
  await goTo(page, drawing, "n24", CROWD);
  const before = await pixels(drawing);
  expect(Object.keys(inPicture(before, [...CROWD, "added"]))).not.toContain(
    "added",
  );

  expect(unlike(await take(page, { scale: 1 }), before)).toBeLessThan(0.01);
  const whole = await take(page, { whole: true, scale: 1 });
  await settle(page);
  await expect
    .poll(async () => unlike(await pixels(drawing), before))
    .toBeLessThan(0.001);

  await page.evaluate(() => (window as unknown as InPage).graph.fit());
  const all: Id[] = [...CROWD, "added"];
  await expect
    .poll(async () => Object.keys(await inView(drawing, all)))
    .toEqual(all);
  await atRest(page, () => inView(drawing, all));
  await expect
    .poll(async () => unlike(whole, await pixels(drawing)))
    .toBeLessThan(0.01);
  expect(errors).toEqual([]);
});

// Run in the page before it opens. Notes, after each frame, what the drawing shows and where the button of the current
// node is; pictures take three more frames to be written, so that there are frames in between
function lookOn() {
  type Method = (this: unknown, ...args: unknown[]) => unknown;
  const replace = (of: object, name: string, by: (own: Method) => Method) =>
    Reflect.set(of, name, by(Reflect.get(of, name) as Method));
  const canvas = HTMLCanvasElement.prototype;
  // Else nothing can be read from it once a frame is over
  replace(
    canvas,
    "getContext",
    (own) =>
      function (kind, options) {
        const kept = { ...(options as object), preserveDrawingBuffer: true };
        return own.call(this, kind, kind === "webgl2" ? kept : options);
      },
  );
  const frame = () => new Promise(requestAnimationFrame);
  const later = async () => {
    for (let i = 0; i < 3; i += 1) await frame();
  };
  replace(
    canvas,
    "toBlob",
    (own) =>
      function (callback, ...rest) {
        const answer = (blob: unknown) =>
          void later().then(() => (callback as (blob: unknown) => void)(blob));
        return own.call(this, answer, ...rest);
      },
  );
  replace(
    OffscreenCanvas.prototype,
    "convertToBlob",
    (own) =>
      async function (...args) {
        const blob = await own.apply(this, args);
        await later();
        return blob;
      },
  );

  const eye = document.createElement("canvas").getContext("2d", {
    willReadFrequently: true,
  })!;
  let first: Uint8ClampedArray | undefined;
  const look = () => {
    const drawing = document.querySelector("[role=img]")!;
    const { width, height } = drawing.getBoundingClientRect();
    Object.assign(eye.canvas, { width, height });
    const canvases = [...drawing.querySelectorAll("canvas")];
    canvases.forEach((it) => eye.drawImage(it, 0, 0, width, height));
    const { data } = eye.getImageData(0, 0, width, height);
    first ??= data;
    let others = 0;
    for (let i = 0; i < data.length; i += 1)
      if (Math.abs(data[i] - first[i]) > 48) others += 1;
    const boxOf = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [x, y, width, height].map(Math.round).join(" ");
    };
    const page = document.documentElement;
    return [
      `${others} pixels are others`,
      ...canvases.map(
        (it) => `canvas ${it.width} ${it.height} at ${boxOf(it)}`,
      ),
      `button at ${boxOf(document.querySelector("[role=application] button")!)}`,
      `page ${page.scrollWidth} ${page.scrollHeight}`,
    ].join(", ");
  };
  const seen = { looks: [] as string[], count: 0 };
  const go = () =>
    requestAnimationFrame(() => {
      // After what the frame draws, which is what it shows
      setTimeout(() => {
        const now = look();
        seen.count += 1;
        if (!seen.looks.includes(now)) seen.looks.push(now);
        go();
      });
    });
  Object.assign(window, { seen, lookOn: go });
}

test("while a picture is taken no frame shows anything else, and nothing is left in the page", async ({
  page,
}) => {
  await still(page);
  await page.addInitScript(lookOn);
  const { drawing, errors, shows } = await open(page, "crowd", CROWD);
  await shows();
  await goTo(page, drawing, "n24", CROWD);
  const canvases = page.locator("canvas");
  const count = await canvases.count();
  const seen = () =>
    page.evaluate(() => {
      const { seen } = window as unknown as InPage;
      return seen;
    });
  await page.evaluate(() => (window as unknown as { lookOn(): void }).lookOn());
  await expect.poll(async () => (await seen()).count).toBeGreaterThan(1);
  for (const options of [{ scale: 3 }, { whole: true }]) {
    const before = await seen();
    await take(page, options);
    await expect
      .poll(async () => (await seen()).count)
      .toBeGreaterThan(before.count + 3);
  }
  await expect
    .poll(async () => (await seen()).looks)
    .toEqual([expect.stringMatching(/^0 pixels are others, canvas/)]);
  await expect(canvases).toHaveCount(count);
  expect(errors).toEqual([]);
});

// The drawing asks the graphics card what is under the pointer and hears of it in a later frame
for (const on of ["a node", "the ground"] as const) {
  test(`a picture of the whole graph changes nothing under a pointer that rests on ${on}`, async ({
    page,
  }) => {
    await still(page);
    const isNode = on === "a node";
    const [query, id, ids] = isNode
      ? (["look", "chest", LOOK] as const)
      : (["crowd", "n24", CROWD] as const);
    const { drawing, shows } = await open(page, query, ids);
    await shows();
    await goTo(page, drawing, id, ids);
    const at = (await inView(drawing, [id]))[id]!;
    const box = (await drawing.boundingBox())!;
    const cursors = () =>
      page.evaluate(async () => {
        const { graph } = window as unknown as InPage;
        const seen = new Set<string>();
        const element = document.querySelector(".sigma-mouse")!;
        for (let i = 0; i < 24; i += 1) {
          if (i % 8 === 2) await graph.toPng?.({ whole: true, scale: 1 });
          await new Promise(requestAnimationFrame);
          seen.add(getComputedStyle(element).cursor);
        }
        return [...seen];
      });
    const cursor = () =>
      page
        .locator(".sigma-mouse")
        .evaluate((element) => getComputedStyle(element).cursor);
    // Along the ground between the nodes, each of which is another one in the whole graph
    const places = isNode
      ? [at]
      : [30, 90, 150, 210].map((far) => ({ x: at.x + far, y: at.y }));
    let count = 0;
    for (const { x, y } of places) {
      await page.mouse.move(box.x + x - 1, box.y + y);
      await page.mouse.move(box.x + x, box.y + y);
      await settle(page);
      const now = await cursor();
      if ((now === "pointer") !== isNode) continue;
      count += 1;
      expect(await cursors()).toEqual([now]);
    }
    expect(count).toBeGreaterThan(0);
  });
}

test("a font that has just changed has its labels chosen anew also where a picture comes first", async ({
  page,
}) => {
  await still(page);
  const pictureAfter = async (isTaken: boolean) => {
    const { drawing, shows } = await open(page, "crowd", CROWD);
    await shows();
    await page.evaluate(async (isTaken) => {
      const { graph } = window as unknown as InPage;
      document.querySelector<HTMLElement>("[role=img]")!.style.fontSize =
        "44px";
      if (isTaken) await graph.toPng?.({ whole: true });
    }, isTaken);
    await settle(page);
    await atRest(page, () => inView(drawing, CROWD));
    return pixels(drawing);
  };
  const wanted = await pictureAfter(false);
  expect(unlike(await pictureAfter(true), wanted)).toBeLessThan(0.001);
});

test("a view that glides is in the picture where it is by then, and glides on to its end", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, shows } = await open(page, "crowd", INNER);
  await shows();
  const home = await inView(drawing, INNER);
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.evaluate(() => (window as unknown as InPage).graph.zoomIn());
  await page.clock.runFor(250);
  const midway = await inView(drawing, INNER);
  const taken = await take(page);
  const whole = await take(page, { whole: true });
  await page.clock.runFor(20);
  const next = await inView(drawing, INNER);
  expect(astray(inPicture(taken, INNER), midway, next, 2)).toEqual([]);
  expect(apart(midway, home)).not.toEqual([]);
  expect(apart(inPicture(whole, INNER), home, 2)).toEqual([]);
  await page.clock.runFor(5000);
  // A step closer is 1.5 times as far from the middle
  const [x, y] = [598 / 2, 384 / 2];
  const wanted = Object.fromEntries(
    Object.entries(home).map(([id, at]) => [
      id,
      { x: x + 1.5 * (at.x - x), y: y + 1.5 * (at.y - y) },
    ]),
  );
  await expect
    .poll(async () => apart(await inView(drawing, INNER), wanted))
    .toEqual([]);
});

test("a graph that glides is in the picture where it is by then, and glides on to its end", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, shows } = await open(page, "crowd", CROWD);
  await shows();
  // Further away, where the new node is in view all the way
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.evaluate(() => {
    const { graph } = window as unknown as InPage;
    for (let step = 0; step < 3; step += 1) graph.zoomOut();
  });
  await page.clock.runFor(2000);
  await press(page, "Grow");
  await expect(drawing).toHaveAccessibleName(/^Picture: 51 nodes/);
  await page.clock.runFor(200);
  const ids: Id[] = ["n24", "added"];
  const midway = await inView(drawing, ids);
  expect(Object.keys(midway)).toEqual(ids);
  const taken = await take(page, { scale: 1 });
  await page.clock.runFor(20);
  const next = await inView(drawing, ids);
  expect(astray(inPicture(taken, ids), midway, next)).toEqual([]);
  await page.clock.runFor(2000);
  // 700 by 100 of the graph's units from the first node, of which the middle one is 180 by -90 away
  await expect
    .poll(async () => {
      const { n24, added } = await inView(drawing, ids);
      if (!n24 || !added) return "not in view";
      const slope = (added.x - n24.x) / (n24.y - added.y);
      // Each place is read to a pixel, and the two are some 40 apart in height
      return Math.abs(slope - 520 / 190) < 0.1;
    })
    .toBe(true);
});

const END = { timeout: 60_000 };

// While the page's frames are held nothing moves, so the picture is of the same moment as the screenshot
async function settling(page: Page) {
  test.slow();
  await page.addInitScript(slowClockAndFrames);
  await page.addInitScript(telling);
  await page.goto("/?case=settle-tree");
  const drawing = page.getByRole("img", { name: /^Settling: / });
  await expect
    .poll(async () => Object.keys(await inView(drawing, TREE)), END)
    .toEqual(TREE);
  await hold(page);
  await expect(drawing).toHaveAttribute("aria-busy", "true");
  return drawing;
}
const settled = (drawing: Locator) =>
  expect(drawing).not.toHaveAttribute("aria-busy", "true", END);

test("a graph that settles is in the picture as it is by then, and settles on with the view on the whole of it", async ({
  page,
}) => {
  const drawing = await settling(page);
  const now = await inView(drawing, TREE);
  const [seen, whole] = [await take(page), await take(page, { whole: true })];
  expect(apart(inPicture(seen, TREE), now, 2)).toEqual([]);
  expect(apart(inPicture(whole, TREE), now, 2)).toEqual([]);
  await release(page);
  await settled(drawing);
  const end = await atRest(page, () => inView(drawing, TREE));
  expect(apart(end, now)).not.toEqual([]);
  await page.evaluate(() => (window as unknown as InPage).graph.fit());
  await settle(page);
  await expect
    .poll(async () => apart(await inView(drawing, TREE), end))
    .toEqual([]);
});

test("a picture of the whole graph while it settles does not take the view back from the user", async ({
  page,
}) => {
  const drawing = await settling(page);
  await drag(page, drawing, { x: 200, y: 0 });
  const whole = await take(page, { whole: true });
  expect(Object.keys(inPicture(whole, TREE))).toEqual(TREE);
  await release(page);
  await settled(drawing);
  const end = await atRest(page, () => inView(drawing, TREE));
  await page.evaluate(() => (window as unknown as InPage).graph.fit());
  await expect
    .poll(async () => apart(await inView(drawing, TREE), end))
    .not.toEqual([]);
});

test("while the nodes are on their way out of sight, a picture waits and is of where they arrive", async ({
  page,
}) => {
  test.slow();
  await still(page);
  await page.addInitScript(slowClockAndFrames);
  await page.addInitScript(telling);
  await page.goto("/?case=settle-tree");
  const drawing = page.getByRole("img", { name: /^Settling: / });
  await expect(drawing).toHaveAttribute("aria-busy", "true", END);
  const taken = await page.evaluate(async () => {
    const { graph } = window as unknown as InPage;
    const picture = graph.toPng?.({ scale: 1 });
    const busy = () =>
      document.querySelector("[role=img]")!.getAttribute("aria-busy");
    const before = busy();
    const blob = await picture!;
    return { before, after: busy(), type: blob.type };
  });
  expect(taken).toEqual({ before: "true", after: "false", type: "image/png" });
});

test("two pictures that are asked for at once are each as asked", async ({
  page,
}) => {
  await still(page);
  const { drawing, shows } = await open(page, "crowd", CROWD);
  await shows();
  const home = await inView(drawing, CROWD);
  await goTo(page, drawing, "n24", CROWD);
  const near = await inView(drawing, CROWD);
  const answers = await ask(page, { whole: true, scale: 1 }, { scale: 3 });
  const [whole, seen] = [
    await read(page, answers[0]),
    await read(page, answers[1]),
  ];
  expect([whole.width, seen.width]).toEqual([598, 3 * 598]);
  expect(apart(inPicture(whole, CROWD), home)).toEqual([]);
  expect(apart(inPicture(seen, CROWD), near, 3)).toEqual([]);
});

// The drawing's module, which the page loads when it needs it
const MODULE = "**/assets/sigma-parts-*.js";

// The page has asked for two pictures and waits for the module, which `go` lets come, or fail
async function loading(page: Page) {
  let go: (now: "continue" | "abort") => void = () => undefined;
  const until = new Promise<"continue" | "abort">((done) => (go = done));
  await page.route(MODULE, async (route) => route[await until]());
  await page.addInitScript(telling);
  const asked = page.waitForRequest(MODULE);
  // Firefox and WebKit call the page loaded only with the module
  await page.goto("/?case=png-early", { waitUntil: "commit" });
  await asked;
  await expect(page.getByLabel("Asked")).toHaveText("1");
  const early = page.evaluate(() => {
    const { early, tell } = window as unknown as InPage;
    return Promise.all(early!.map(tell));
  });
  // Nothing has been answered after two frames
  const waits = page.evaluate(async () => {
    const { early, tell } = window as unknown as InPage;
    const frames = new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    );
    return Promise.race([...early!.map(tell), frames.then(() => "waits")]);
  });
  expect(await waits).toBe("waits");
  return { go, early };
}

test("pictures that are asked for while the drawing is loading come with it, each as asked, and an effect that asks does so once", async ({
  page,
}) => {
  const { go, early } = await loading(page);
  go("continue");
  const answers = await early;
  const [filled, clear] = [
    await read(page, answers[0]),
    await read(page, answers[1]),
  ];
  expect([filled.width, clear.width]).toEqual([598, 3 * 598]);
  expect([filled.data[3], clear.data[3]]).toEqual([255, 0]);
  for (const shown of [filled, clear])
    expect(Object.keys(inPicture(shown, LOOK))).toEqual(LOOK);
  await settle(page);
  await expect(page.getByLabel("Asked")).toHaveText("1");
});

test("without a drawing that could be loaded a picture is refused, for calls before and after, and a production build says nothing in the console", async ({
  page,
}) => {
  const said: string[] = [];
  page.on("console", (message) => said.push(message.text()));
  const { go, early } = await loading(page);
  go("abort");
  expect(unrefused(await early, /load|start|fail|could not be drawn/i)).toEqual(
    [],
  );
  expect(
    unrefused(await ask(page, {}), /load|start|fail|could not be drawn/i),
  ).toEqual([]);
  expect(said.filter((text) => text.includes("SvelteKG"))).toEqual([]);
});

test("a graph that is taken off the page refuses the pictures that wait for its drawing, and later ones", async ({
  page,
}) => {
  const { go, early } = await loading(page);
  await press(page, "Take it off the page");
  expect(
    unrefused(await early, /destroyed|removed|gone|no longer|unmounted/i),
  ).toEqual([]);
  expect(
    unrefused(
      await ask(page, {}),
      /destroyed|removed|gone|no longer|unmounted/i,
    ),
  ).toEqual([]);
  go("continue");
});

test("a picture asked for in the step in which a drawn graph is taken away is refused, with the reason", async ({
  page,
}) => {
  const { drawing, shows } = await open(page, "look", LOOK);
  await shows();
  await atRest(page, () => inView(drawing, LOOK));
  await press(page, "Save and close");
  await expect(drawing).toHaveCount(0);
  await expect(page.getByLabel("Saved")).toHaveText(
    "The graph is no longer on the page, so there is no picture of it.",
  );
});

test("while the browser has taken the drawing away a picture is refused, and is there again with the drawing", async ({
  page,
}) => {
  const { drawing, shows } = await open(page, "look", LOOK);
  await shows();
  const before = await inView(drawing, LOOK);
  const extension = await drawing
    .locator("canvas")
    .first()
    .evaluateHandle((canvas: HTMLCanvasElement) =>
      canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!,
    );
  await extension.evaluate((it) => it.loseContext());
  await expect(page.getByText(/^The browser has stopped/)).toBeVisible();
  expect(unrefused(await ask(page, {}), /browser/i)).toEqual([]);
  await extension.evaluate((it) => it.restoreContext());
  await expect(page.getByText(/^The browser has stopped/)).toHaveCount(0);
  await shows();
  expect(apart(inPicture(await take(page), LOOK), before, 2)).toEqual([]);
});

test("a graph whose data are gone refuses a picture", async ({ page }) => {
  const { shows } = await open(page, "look", LOOK);
  await shows();
  await press(page, "Empty the data");
  await expect(page.getByText("No graph to show")).toBeVisible();
  expect(
    unrefused(await ask(page, {}), /empty|no node|no graph|nothing/i),
  ).toEqual([]);
});

test("a scale that is no size, or larger than any browser can make, is refused, and leaves the drawing as it was", async ({
  page,
}) => {
  const { drawing, errors, shows } = await open(page, "look", LOOK);
  await shows();
  const before = await pixels(drawing);
  const answers = await ask(
    page,
    ...[0, -1, NaN, Infinity].map((scale) => ({ scale })),
  );
  expect(unrefused(answers, /scale/i)).toEqual([]);
  expect(unrefused(await ask(page, { scale: 1000 }), /large|big/i)).toEqual([]);
  await settle(page);
  await expect
    .poll(async () => unlike(await pixels(drawing), before))
    .toBeLessThan(0.001);
  expect(unlike(await take(page, { scale: 1 }), before)).toBeLessThan(0.01);
  expect(errors).toEqual([]);
});

// How large a picture can be is the browser's and the graphics card's. WebGL makes one that is too large smaller
// without a word, so each is either whole, with its last node where it belongs, or refused. Chromium stretches such a
// one to the size that was asked for, which this test does not see
test("a picture that is thousands of pixels wide is whole or refused, never a part", async ({
  page,
}) => {
  const { drawing, shows } = await open(page, "low", CROWD);
  await shows();
  const { n24 } = await inView(drawing, ["n24"]);
  const results = await page.evaluate(
    async ({ x, y }) => {
      const { graph } = window as unknown as InPage;
      const results: string[] = [];
      for (const scale of [4, 15, 30, 50]) {
        const blob = await graph
          .toPng?.({ scale })
          .catch((error: unknown) => String(error));
        if (!(blob instanceof Blob)) {
          results.push(blob ?? "GraphView has no toPng()");
          continue;
        }
        const image = await createImageBitmap(blob);
        const one = new OffscreenCanvas(1, 1).getContext("2d")!;
        one.drawImage(image, -Math.round(x * scale), -Math.round(y * scale));
        const [r, g, b] = one.getImageData(0, 0, 1, 1).data;
        const { width, height } = image;
        image.close();
        const isWhole =
          width === 598 * scale &&
          height === 40 * scale &&
          Math.abs(r - 208) + g + Math.abs(b - 208) < 30;
        results.push(isWhole ? "whole" : `${width} ${height}, ${r} ${g} ${b}`);
      }
      return results;
    },
    { ...n24! },
  );
  expect(results[0]).toBe("whole");
  expect(
    results.filter(
      (it) => it !== "whole" && !/^Error: .*(large|big)/i.test(it),
    ),
  ).toEqual([]);
});

const WAYS: [string, string, Options][] = [
  ["the whole graph", "png-look", { whole: true }],
  ["no surface", "png-look", { whole: true, surface: false }],
  ["another scale", "png-look", { scale: 3 }],
  ["names on pills", "pills-clear", { surface: false }],
];
for (const [what, name, options] of WAYS)
  test(`where the browser never answers, the same picture comes all the same: ${what}`, async ({
    page,
  }) => {
    await page.addInitScript(telling);
    await page.goto(`/?case=${name}`);
    const drawing = page.locator(".skg-drawing");
    await expect(drawing).toHaveAttribute("aria-busy", "false");
    const [usual] = await ask(page, options);
    expect(usual).toMatchObject({ type: "image/png" });
    await page.evaluate(() => {
      const { prototype } = HTMLCanvasElement;
      const own = Reflect.get(prototype, "toBlob") as () => void;
      prototype.toBlob = () => {
        // Once
        prototype.toBlob = own;
      };
    });
    const [silent, next] = await ask(page, options, options);
    expect(silent).toEqual(usual);
    expect(next).toEqual(usual);
  });

// Graphs of boxes, which have a size of their own: 41 boxes in two columns, the red one at the top and the blue one at the
// bottom of the second (site/src/Content.svelte), or those of site/src/Boxes.svelte
async function openBoxes(page: Page, scene: string) {
  const { errors, violations } = watch(page);
  await page.addInitScript(telling);
  await page.goto(`/?case=${scene}`);
  const drawing = page.locator(".skg-drawing");
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  await settle(page);
  return { drawing, errors, violations };
}
// What stays free around a graph that is seen whole
const FREE = 30;

// How far the letters of a box reach. How many pixels they have is the font's and the smoothing's
function lettersOf(shown: ReturnType<typeof search>, fill: Rgb) {
  const { left, top, width, height } = shown.find(like(fill));
  const across: number[] = [];
  const down: number[] = [];
  for (let y = top + 4; y < top + height - 4; y += 1)
    for (let x = left + 4; x < left + width - 4; x += 1)
      if (contrast(shown.at(x, y), fill) > 2) {
        across.push(x);
        down.push(y);
      }
  const long = (all: number[]) =>
    all.reduce((most, one) => Math.max(most, one), 0) -
    all.reduce((least, one) => Math.min(least, one), Infinity);
  return { width: long(across), height: long(down) };
}

for (const width of [1280, 390])
  test(`the picture of a tall graph of boxes has all of it at 1:1 with its letters, in a window ${width} pixels wide`, async ({
    page,
  }) => {
    await still(page);
    await page.setViewportSize({ width, height: 800 });
    const narrow = width < 400 ? "-narrow" : "-high";
    // Higher than its drawing may be: it begins at 1:1 with its root in the middle, and the red box is at its top
    const { drawing, violations } = await openBoxes(page, `content${narrow}`);
    await expect.poll(violations).toEqual([]);
    for (const down of width < 400 ? [] : [350, 350, 350]) {
      await page.mouse.move(20, 100);
      await page.mouse.down();
      await page.mouse.move(20, 100 + down, { steps: 5 });
      await page.mouse.up();
    }
    await settle(page);
    const onPage = await picture(drawing);
    const wanted = onPage.find(like(FILL.red));
    const shown = await take(page, { whole: true });
    const found = search(shown);
    const [red, blue] = [FILL.red, FILL.blue].map((it) => found.find(like(it)));
    expect(Math.abs(red.width - 2 * wanted.width)).toBeLessThanOrEqual(3);
    expect(Math.abs(red.height - 2 * wanted.height)).toBeLessThanOrEqual(3);
    const letters = lettersOf(found, FILL.red);
    const usual = lettersOf(onPage, FILL.red);
    expect(Math.abs(letters.width - 2 * usual.width)).toBeLessThanOrEqual(5);
    expect(Math.abs(letters.height - 2 * usual.height)).toBeLessThanOrEqual(5);
    // As large as the graph, and what stays free around it. Which box is the widest is the font's
    const fills = [FILL.red, FILL.blue, [128, 128, 128] as const].map(like);
    const all = found.find((colour) => fills.some((is) => is(colour)));
    const beyond = [
      shown.width - (all.left + all.width),
      shown.height - (blue.top + blue.height),
    ];
    for (const free of beyond) {
      expect(free).toBeGreaterThan(2 * FREE - 3);
      expect(free).toBeLessThan(2 * FREE + 6);
    }
    expect(shown.height).toBeGreaterThan(3000);
  });

test("a picture of the whole of boxes changes nothing on the page: no frame, no size, no layout, and nothing is told", async ({
  page,
}) => {
  await still(page);
  await page.addInitScript(lookOn);
  const { drawing, errors } = await openBoxes(page, "content-own-map");
  const at = (await picture(drawing)).find(like(FILL.red));
  const box = (await drawing.boundingBox())!;
  await page.mouse.move(box.x + at.left + 9, box.y + at.top + 9);
  await page.getByRole("application").getByRole("button").focus();
  await settle(page);
  // The layout's own count, and the heights that the drawing has had
  const told = () =>
    page.evaluate(() => {
      const { heights, asked } = window as unknown as {
        heights: number[];
        asked: number;
      };
      return { heights: heights.length, asked, scroll: window.scrollY };
    });
  const before = await told();
  const seen = () => page.evaluate(() => (window as unknown as InPage).seen);
  const shownBefore = await pixels(drawing);
  await page.evaluate(() => (window as unknown as { lookOn(): void }).lookOn());
  await expect.poll(async () => (await seen()).count).toBeGreaterThan(1);
  const { count } = await seen();
  const shown = await take(page, { whole: true });
  expect(shown.height).toBeGreaterThan(2 * 40 * 60);
  await expect
    .poll(async () => (await seen()).count)
    .toBeGreaterThan(count + 3);
  expect((await seen()).looks).toEqual([
    expect.stringMatching(/^0 pixels are others, canvas/),
  ]);
  expect(await told()).toEqual(before);
  expect(unlike(await pixels(drawing), shownBefore)).toBeLessThan(0.001);
  const own = await drawing.evaluate((element) =>
    Object.keys(Object.getOwnPropertyDescriptors(element)).filter((key) =>
      key.startsWith("offset"),
    ),
  );
  expect(own).toEqual([]);
  expect(errors).toEqual([]);
});

test("a view of boxes that glides under a pointer glides on after a picture of the whole, and nobody is told of it", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing } = await openBoxes(page, "boxes-pair");
  const red = async () => {
    const { left, top, width } = (await picture(drawing)).find(like(FILL.red));
    return { left, top, width };
  };
  const events = page.getByRole("list", { name: "Events" });
  const zoomed = async (isTaken: boolean) => {
    await page.evaluate(() => (window as unknown as InPage).graph.fit());
    await page.clock.runFor(5000);
    const { left, top } = await red();
    const { x, y } = (await drawing.boundingBox())!;
    await page.mouse.move(x + left + 20, y + top + 20);
    // The graphics card answers what is there in its own time, which the page's clock does not hold
    await expect
      .poll(async () => {
        await page.clock.runFor(100);
        return events.textContent();
      })
      .toContain("point red");
    await page.clock.runFor(1000);
    await page.evaluate(() => (window as unknown as InPage).graph.zoomIn());
    await page.clock.runFor(100);
    const before = (await events.textContent())!;
    const midway = await red();
    if (isTaken) await take(page, { whole: true });
    await page.clock.runFor(20);
    await expect(events).toHaveText(before);
    await page.clock.runFor(5000);
    return { midway, end: await red(), told: before };
  };
  await page.clock.pauseAt(Date.now() + 60_000);
  const plain = await zoomed(false);
  const taken = await zoomed(true);
  expect(taken.end).toEqual(plain.end);
  expect(taken.end.width).toBeGreaterThan(taken.midway.width);
  expect(taken.told).toBe(plain.told);
});

test("a picture of boxes that is larger than the graphics card can make is made smaller, with all of the graph", async ({
  page,
}) => {
  await still(page);
  await page.addInitScript(() => {
    const { prototype } = WebGL2RenderingContext;
    const own = Reflect.get(prototype, "getParameter") as (
      name: number,
    ) => unknown;
    prototype.getParameter = function (name: number) {
      return name === this.MAX_RENDERBUFFER_SIZE
        ? 3000
        : Reflect.apply(own, this, [name]);
    };
  });
  await openBoxes(page, "content-high");
  const one = await take(page, { whole: true, scale: 0.5 });
  const shown = await take(page, { whole: true });
  expect(shown.height).toBe(3000);
  const scale = shown.height / (2 * one.height);
  expect(shown.width).toBeCloseTo(2 * one.width * scale, -0.5);
  const found = search(shown);
  for (const fill of [FILL.red, FILL.blue])
    expect(found.find(like(fill)).height).toBeGreaterThan(20 * scale);
  const box = found.find(like(FILL.red));
  const letters = lettersOf(found, FILL.red);
  expect(letters.width).toBeGreaterThan(box.width / 2);
  expect(letters.height).toBeGreaterThan(box.height / 3);
});

test("the names beside dots are whole in the picture of a graph with boxes, as large as on the page at 1:1", async ({
  page,
}) => {
  await still(page);
  await openBoxes(page, "boxes-dot-names");
  const shown = await take(page, { whole: true, scale: 1 });
  const found = search(shown);
  const dots = found.find(like([128, 128, 128]));
  // Five dots, 24 pixels apart, which the page shows smaller. Each has a name beside it, on either side
  expect(dots.height).toBeGreaterThan(4 * 24 + 15);
  // Orange on white, also where a pixel is drawn in part. Lines have more blue than green, and dots as much
  const isInk = ([, green, blue]: Rgb) => green - blue > 25;
  // Where the ink on one side of a dot is, in pixels from it: as far as the edge of the picture
  const inkBeside = (y: number, way: 1 | -1) => {
    const from = way === 1 ? dots.left + dots.width : dots.left - 1;
    return Array.from({ length: 300 }, (_, far) => far).filter((far) => {
      const x = from + way * far;
      if (x < 0 || x >= shown.width) return false;
      for (let dy = -10; dy <= 10; dy += 1)
        if (isInk(found.at(x, y + dy))) return true;
      return false;
    });
  };
  // Each begins or ends beside its dot, and has its other end further than one word away
  const isNamed = [0, 1, 2, 3, 4].map((row) => {
    const y = Math.round(dots.top + 10 + 24 * row);
    return ([1, -1] as const).some((way) => {
      const ink = inkBeside(y, way);
      return ink.length > 0 && ink[0] < 20 && ink.at(-1)! > 80;
    });
  });
  expect(isNamed).toEqual([true, true, true, true, true]);
  const names = found.find(isInk);
  expect(names.left).toBeGreaterThan(5);
  expect(shown.width - names.left - names.width).toBeGreaterThan(5);
});

test("a line whose way is chosen runs in the picture of boxes as on the page", async ({
  page,
}) => {
  await still(page);
  await openBoxes(page, "met-way");
  const found = search(await take(page, { whole: true }));
  const [red, blue] = [FILL.red, FILL.blue].map((it) => found.find(like(it)));
  const from = { x: red.left + red.width + 24, y: red.top + red.height / 2 };
  const to = { x: blue.left - 24, y: blue.top + blue.height / 2 };
  // At a share of the way from one to the other, as the crow flies
  const isLine = (share: number) =>
    like(FILL.green)(
      found.at(
        from.x + share * (to.x - from.x),
        from.y + share * (to.y - from.y),
      ),
    );
  expect([0, 1].map(isLine)).toEqual([true, true]);
  // It leaves and comes level, and so is no straight one
  expect([1 / 6, 5 / 6].map(isLine)).toEqual([false, false]);
});
