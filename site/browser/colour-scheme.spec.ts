// The drawing in the page's colour scheme, on a page of synthetic data (src/Scheme.svelte): what its pixels show on a
// dark page, on a light one, with the application's own tokens, and when the scheme changes while the graph is there.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  contrast,
  decode,
  like,
  picture,
  pixels,
  search,
  settle,
  unlike,
  watch,
  type Picture,
  type Pixels,
  type Rgb,
} from "./page.ts";

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
// Darker or lighter than the middle grey that stands as far from white as from black
const isDark = (colour: Rgb) =>
  contrast(colour, WHITE) > contrast(colour, BLACK);

// Fewer than this are no name, no line and no ring
const INK = 100;
const SOLID = 40;
const RING = 88;

const drawingOf = (page: Page) => page.getByRole("img", { name: /^Scheme: / });
const mapOf = (page: Page) =>
  page.getByRole("img", { name: "Overview of the graph" });
// By their class: a sample has no role or name, being hidden from assistive technology
const samplesOf = (page: Page) =>
  page.getByRole("group", { name: "Legend" }).locator(".skg-sample");

const full = async (page: Page) => pixels(drawingOf(page));

async function open(
  page: Page,
  query = "scheme",
  system: "light" | "dark" = "light",
) {
  const watched = watch(page);
  await page.emulateMedia({ colorScheme: system, reducedMotion: "reduce" });
  await page.goto(`/?case=${query}`);
  await expect(drawingOf(page)).toHaveAttribute("aria-busy", "false");
  await expect(mapOf(page)).toBeVisible();
  // Read before the first screenshot, which in WebKit raises a violation of its own
  await expect.poll(watched.violations).toEqual([]);
  await atRest(page, async () => (await full(page)).data.toString("base64"));
  return watched;
}

// What the application's page has over the drawing: the buttons and the map
const OVER = ".skg-controls, .skg-minimap";

async function without(page: Page, selector: string) {
  const hidden = page.locator(selector);
  const put = (unseen: boolean) =>
    hidden.evaluateAll((elements, unseen) => {
      for (const element of elements)
        element.classList.toggle("props-unseen", unseen);
    }, unseen);
  await put(true);
  await settle(page);
  const shot = await full(page);
  await put(false);
  return search(shot);
}

// The drawing by itself, without and with the names
const bare = (page: Page) => without(page, `${OVER}, canvas.skg-labels`);
const named = (page: Page) => without(page, OVER);

// The colour of the drawing where nothing is drawn
const surfaceOf = (shown: Picture) => shown.at(4, 4);
const surface = async (element: Locator) =>
  surfaceOf(await picture(element, 0));

function eachPixel(
  { width, height }: Picture,
  see: (x: number, y: number) => void,
) {
  for (let y = 3; y < height - 3; y += 1)
    for (let x = 3; x < width - 3; x += 1) see(x, y);
}

// How many pixels of the names stand out from the surface as text must
async function readable(page: Page) {
  const [under, over] = [await bare(page), await named(page)];
  const ground = surfaceOf(under);
  let count = 0;
  eachPixel(over, (x, y) => {
    const ink = over.at(x, y);
    if (String(ink) !== String(under.at(x, y)) && contrast(ink, ground) >= 4.5)
      count += 1;
  });
  return count;
}

const AROUND = [-1, 0, 1];

// The colours of nodes, lines and borders: of the pixels that no neighbour stands out more than, so that the mixes at
// their edges are not counted
function solids(shown: Picture) {
  const ground = surfaceOf(shown);
  const off = (x: number, y: number) => contrast(shown.at(x, y), ground);
  const seen = new Map<string, number>();
  eachPixel(shown, (x, y) => {
    const own = off(x, y);
    const beside = AROUND.flatMap((dy) =>
      AROUND.map((dx) => off(x + dx, y + dy)),
    );
    if (own < 1.1 || Math.max(...beside) > own * 1.02) return;
    const colour = String(shown.at(x, y));
    seen.set(colour, (seen.get(colour) ?? 0) + 1);
  });
  return [...seen]
    .filter(([, count]) => count >= SOLID)
    .map(([colour]) => colour.split(",").map(Number) as unknown as Rgb);
}

// Whether a colour is most of another on the way there from the surface, as a line between pixels is painted
const isShadeOf = (colour: Rgb, full: Rgb, ground: Rgb) => {
  const way = full.map((value, i) => value - ground[i]);
  const gone = colour.map((value, i) => value - ground[i]);
  const share =
    way.reduce((sum, value, i) => sum + value * gone[i], 0) /
    way.reduce((sum, value) => sum + value * value, 0);
  const aside = Math.hypot(...gone.map((value, i) => value - share * way[i]));
  return share >= 0.75 && share < 1 && aside <= 4;
};

async function drawnColours(page: Page) {
  const shown = await bare(page);
  const ground = surfaceOf(shown);
  const colours = solids(shown);
  return {
    // The nodes, the edges and the selected node's border at least
    kinds: colours.length >= 3,
    faint: colours.filter(
      (it) =>
        contrast(it, ground) < 3 &&
        !colours.some((full) => isShadeOf(it, full, ground)),
    ),
  };
}

// The surface of the map and of every sample of the legend
async function besides(page: Page) {
  const samples = await samplesOf(page).all();
  return [
    String(await surface(mapOf(page))),
    ...new Set(
      await Promise.all(
        samples.map(async (it) => String((await picture(it, 0)).at(1, 1))),
      ),
    ),
  ];
}

test("on a dark page a graph without a style is dark, its names are readable and its nodes, edges and selection stand out", async ({
  page,
}) => {
  await open(page, "scheme&scheme=dark");
  await expect.poll(async () => isDark(surfaceOf(await bare(page)))).toBe(true);
  await expect.poll(() => readable(page)).toBeGreaterThan(INK);
  await expect
    .poll(() => drawnColours(page))
    .toEqual({ kinds: true, faint: [] });
});

// The pixels that are another than before and stand out from the surface, at a distance from a point
function marked(
  before: Picture,
  after: Picture,
  at: { x: number; y: number },
  [near, far]: readonly [number, number],
) {
  const ground = surfaceOf(after);
  let count = 0;
  eachPixel(after, (x, y) => {
    const away = Math.hypot(x - at.x, y - at.y);
    if (away < near || away > far) return;
    const colour = after.at(x, y);
    if (
      contrast(colour, before.at(x, y)) >= 1.5 &&
      contrast(colour, ground) >= 3
    )
      count += 1;
  });
  return count;
}

test("on a dark page the hovered node and the keyboard's focus ring stand out from the surface", async ({
  page,
}) => {
  await open(page, "scheme&scheme=dark");
  await expect.poll(async () => isDark(surfaceOf(await bare(page)))).toBe(true);
  // A node in the middle of the drawing, which is not the selected one
  await page.evaluate(() =>
    (window as unknown as { graph: { flyTo(id: string): void } }).graph.flyTo(
      "n1",
    ),
  );
  await settle(page);
  const before = await bare(page);
  const { width, height } = (await drawingOf(page).boundingBox())!;
  const middle = { x: width / 2, y: height / 2 };
  await drawingOf(page).hover({ position: middle });
  await expect
    .poll(async () => marked(before, await bare(page), middle, [0, 40]))
    .toBeGreaterThan(SOLID);

  await page.mouse.move(0, height + 200);
  await settle(page);
  const unfocused = await bare(page);
  // By its class: it is named after whichever node is the current one
  const current = page.locator(".skg-current");
  await current.focus();
  await expect(current).toBeFocused();
  await expect
    .poll(async () => {
      const shown = await bare(page);
      const box = (await current.boundingBox())!;
      const over = (await drawingOf(page).boundingBox())!;
      const at = {
        x: box.x - over.x + box.width / 2,
        y: box.y - over.y + box.height / 2,
      };
      // Outside the node, which the button reaches beyond: what its own hovered look changes does not count
      const radius = box.width / 2;
      return marked(unfocused, shown, at, [radius - 3, radius + 3]);
    })
    .toBeGreaterThan(RING);
});

async function pngSurface(page: Page) {
  const base64 = await page.evaluate(async () => {
    const { graph } = window as unknown as {
      graph: { toPng(): Promise<Blob> };
    };
    const bytes = new Uint8Array(await (await graph.toPng()).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  });
  return String(search(await decode(page, base64)).at(4, 4));
}

test("on a dark page the map, the legend's samples and the PNG have the drawing's surface, and the map's frame stands out", async ({
  page,
}) => {
  await open(page, "scheme&scheme=dark");
  await expect.poll(async () => isDark(surfaceOf(await bare(page)))).toBe(true);
  const ground = String(surfaceOf(await bare(page)));
  await expect.poll(() => besides(page)).toEqual([ground, ground]);
  await expect.poll(() => pngSurface(page)).toBe(ground);
  // Closer, so that the frame is inside the map
  await page.evaluate(() => {
    const { graph } = window as unknown as { graph: { zoomIn(): void } };
    graph.zoomIn();
    graph.zoomIn();
  });
  await expect
    .poll(async () => {
      const shown = await picture(mapOf(page), 0);
      // By its class: the frame is a part of the map's picture
      const frame = await mapOf(page)
        .locator(".skg-minimap-frame")
        .boundingBox();
      const map = (await mapOf(page).boundingBox())!;
      const left = frame!.x - map.x;
      const row = frame!.y - map.y + frame!.height / 2;
      return Math.max(
        ...[-1, 0, 1].map((out) =>
          contrast(shown.at(left + out, row), surfaceOf(shown)),
        ),
      );
    })
    .toBeGreaterThanOrEqual(3);
});

const differs = async (page: Page, from: Pixels) =>
  unlike(await full(page), from);

test("a page that is light or sets no colour scheme is white with #1f2937 names, whatever the system's scheme", async ({
  page,
}) => {
  // Twelve pages
  test.slow();
  const LIGHT = "drawing=%23ffffff&label=%231f2937";
  for (const [scheme, system] of [
    ["normal", "light"],
    ["normal", "dark"],
    ["light", "dark"],
  ] as const) {
    const query = `scheme&scheme=${scheme}`;
    await open(page, `${query}&${LIGHT}`, system);
    const wanted = await full(page);
    // Without tokens, and with one of the two only
    for (const tokens of ["", ...LIGHT.split("&")]) {
      await open(page, `${query}&${tokens}`, system);
      const why = `${scheme} page, ${system} system, ${tokens}`;
      await expect.poll(() => differs(page, wanted), why).toBe(0);
      await expect.poll(async () => surfaceOf(await bare(page))).toEqual(WHITE);
      await expect
        .poll(() => besides(page), why)
        .toEqual([String(WHITE), String(WHITE)]);
    }
  }
});

test("on a dark page the application's tokens and colours are kept as they are", async ({
  page,
}) => {
  const ground: Rgb = [32, 48, 64];
  const label: Rgb = [255, 102, 0];
  const colours: Rgb[] = [
    [37, 99, 235],
    [194, 65, 12],
    [21, 128, 61],
    [168, 85, 247],
    [219, 39, 119],
  ];
  await open(page, "scheme-types&drawing=%23203040&label=%23ff6600", "dark");
  await expect.poll(async () => surfaceOf(await bare(page))).toEqual(ground);
  await expect
    .poll(async () => (await named(page)).find(like(label)).count)
    .toBeGreaterThan(SOLID);
  await expect
    .poll(async () => {
      const shown = await bare(page);
      return colours.filter((it) => shown.find(like(it)).count < SOLID);
    })
    .toEqual([]);
  await expect
    .poll(() => besides(page))
    .toEqual([String(ground), String(ground)]);
});

test("on a dark page a light surface token alone, or a dark name token alone, gives a light graph with readable names", async ({
  page,
}) => {
  await open(page);
  const light = await bare(page);
  const lines = (shown: Picture) => solids(shown).map(String).sort();
  await open(page, "scheme&drawing=%23ffffff", "dark");
  await expect.poll(async () => surfaceOf(await bare(page))).toEqual(WHITE);
  await expect.poll(() => readable(page)).toBeGreaterThan(INK);
  // The nodes, edges and selection of a light page, and its map and samples
  await expect.poll(async () => lines(await bare(page))).toEqual(lines(light));
  await expect
    .poll(() => besides(page))
    .toEqual([String(WHITE), String(WHITE)]);

  await open(page, "scheme&label=%231f2937", "dark");
  await expect
    .poll(async () => contrast(surfaceOf(await bare(page)), [31, 41, 55]))
    .toBeGreaterThanOrEqual(4.5);
  await expect.poll(() => readable(page)).toBeGreaterThan(INK);
});

test("a surface token that a script changes alone is followed at once, by the outline of the names too", async ({
  page,
}) => {
  await open(page, "scheme&label=%23767676&drawing=%23181818");
  const wanted = await full(page);
  await open(page, "scheme&label=%23767676");
  await expect.poll(() => differs(page, wanted)).toBeGreaterThan(0.1);
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--skg-drawing", "#181818"),
  );
  await expect.poll(() => differs(page, wanted)).toBeLessThan(0.001);
});

// The share of the pixels that something is drawn on in one of the two only, whatever its colour
function elsewhere(one: Picture, other: Picture) {
  const isDrawn = (shown: Picture, x: number, y: number) =>
    contrast(shown.at(x, y), surfaceOf(shown)) >= 1.8;
  let [moved, drawn] = [0, 0];
  eachPixel(one, (x, y) => {
    const [a, b] = [isDrawn(one, x, y), isDrawn(other, x, y)];
    if (a || b) drawn += 1;
    if (a !== b) moved += 1;
  });
  return moved / drawn;
}

type Switch = (page: Page, to: "light" | "dark") => Promise<unknown>;
// The page's scheme under rules of the page about transitions, by which the package hears of other colours. As long as the
// change lasts, or for good
const under =
  (rules: string, isKept: boolean): Switch =>
  (page, to) =>
    page.evaluate(
      ({ to, rules, isKept }) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(rules);
        document.adoptedStyleSheets = [sheet];
        const { documentElement: root } = document;
        // The rules hold before the change, and the change is seen under them
        void getComputedStyle(root).color;
        root.style.setProperty("color-scheme", to);
        void getComputedStyle(root).color;
        if (!isKept) document.adoptedStyleSheets = [];
      },
      { to, rules, isKept },
    );
const SWITCHES: readonly (readonly [string, Switch])[] = [
  [
    "the page's color-scheme",
    (page, to) =>
      page.evaluate(
        (to) => document.documentElement.style.setProperty("color-scheme", to),
        to,
      ),
  ],
  ["the system's scheme", (page, to) => page.emulateMedia({ colorScheme: to })],
  [
    "the page's color-scheme, by a switch that stops all transitions meanwhile,",
    under("* { transition: none !important }", false),
  ],
  [
    "the page's color-scheme, where the page cuts all transitions short,",
    under("* { transition-duration: 0.01ms !important }", true),
  ],
  [
    "the page's color-scheme, where the page has all colours take their time,",
    under(
      "* { transition: color 300ms, background-color 300ms !important }",
      true,
    ),
  ],
];

for (const [name, change] of SWITCHES)
  test(`when ${name} changes, the drawing, its names and the map follow by themselves and the nodes stay`, async ({
    page,
  }) => {
    await open(page, "scheme", "dark");
    const wanted = await full(page);
    const { errors, violations } = await open(page);
    const before = await full(page);
    const places = await bare(page);
    await change(page, "dark");
    // All of it, the outline of the names too, as on a page that is dark from the start
    await expect.poll(() => differs(page, wanted)).toBeLessThan(0.001);
    await expect
      .poll(async () => {
        const ground = String(surfaceOf(await bare(page)));
        return (await besides(page)).filter((it) => it !== ground);
      })
      .toEqual([]);
    await expect
      .poll(async () => elsewhere(places, await bare(page)))
      .toBeLessThan(0.15);
    await change(page, "light");
    await expect.poll(() => differs(page, before)).toBeLessThan(0.001);
    expect(errors).toEqual([]);
    // Screenshots have WebKit report a style of Playwright's own
    await expect
      .poll(async () =>
        (await violations()).filter(
          (it) => (it as { sourceFile?: string }).sourceFile,
        ),
      )
      .toEqual([]);
  });
