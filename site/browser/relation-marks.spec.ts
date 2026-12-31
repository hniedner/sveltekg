// The strokes across the lines of a kind that has `mark: "struck"`, by pixels: what the marks add to a picture of the same
// view (strokes.ts). All lines are on one page (site/src/Marks.svelte), each told by its place. What needs no pixels:
// src/lib/relation-marks.test.ts
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  decode,
  picture,
  search,
  settle,
  spots,
  unlike,
  pixels,
  watch,
  type Rgb,
  type Spot,
} from "./page.ts";
import {
  changedIn,
  faultsOf,
  nodesCovered,
  placesIn,
  rgbOf,
  seenAt,
  strokesByLine,
  type Look,
  type Seen,
} from "./strokes.ts";
import {
  lineOf,
  LINES,
  NAMES,
  ON_DARK,
  STATES,
  type Name,
} from "../../test/marked-lines.ts";

// WebKit's screen has two pixels to one if it is not told
test.use({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  contextOptions: { reducedMotion: "reduce" },
});

const STRUCK = NAMES.filter((name) => lineOf(name).struck);
// All but the one whose strokes are partly under a node
const OPEN = STRUCK.filter((name) => name !== "covered");

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).dispatchEvent("click");

async function open(page: Page) {
  const { errors, violations } = watch(page);
  await page.goto("/?case=marks");
  const drawing = page.getByRole("img", { name: /^Marks: / });
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  const isPlaced = () =>
    expect
      .poll(async () => placesIn(await picture(drawing)) !== undefined)
      .toBe(true);
  /** The view as it is without marks */
  const bare = async (): Promise<Seen> => {
    await isPlaced();
    await atRest(page, async () => String(await drawing.screenshot()));
    return picture(drawing);
  };
  const toggle = () => press(page, "Marks");
  return { drawing, bare, toggle, errors, violations };
}

/** Polls until the marks have added to `bare` what they are to add */
const expectStrokes = (
  drawing: Locator,
  bare: Seen,
  names: readonly Name[],
  looks: Partial<Record<Name, Look>> = {},
) =>
  expect
    .poll(async () => {
      const marked = await picture(drawing);
      return names.flatMap((name) =>
        faultsOf(name, [bare, marked], looks[name]),
      );
    })
    .toEqual([]);

test("a struck line has two slanted strokes across it near its arrow head, in its colour, on both sides of it: thin, wide, dashed, curved, beside another, as a loop, and in its middle where it is short", async ({
  page,
}) => {
  const { drawing, bare, toggle, errors, violations } = await open(page);
  await toggle();
  await settle(page);
  // Before the first screenshot, which in WebKit raises a violation of its own
  await expect.poll(violations).toEqual([]);
  await toggle();
  const before = await bare();
  await toggle();
  await expectStrokes(drawing, before, OPEN);
  expect(errors).toEqual([]);
});

test("marks add strokes to the lines of their kinds alone, cover no node, are not on the overview map, and go without a trace", async ({
  page,
}) => {
  const { drawing, bare, toggle } = await open(page);
  const map = page.locator(".skg-minimap");
  const before = await bare();
  const [drawn, mapped] = [await pixels(drawing), await pixels(map)];
  await toggle();
  await expect
    .poll(async () =>
      Object.keys(strokesByLine([before, await picture(drawing)])).sort(),
    )
    .toEqual([...STRUCK].sort());
  await expect
    .poll(async () => nodesCovered([before, await picture(drawing)]))
    .toBe(0);
  await expect.poll(async () => unlike(await pixels(map), mapped)).toBe(0);
  await toggle();
  await expect.poll(async () => unlike(await pixels(drawing), drawn)).toBe(0);
});

// The names of lines are written in a colour of their own
const NAME: Rgb = [255, 102, 0];

test("the strokes have the colour of a line that is muted, pointed at or chosen, and leave its name to be read", async ({
  page,
}) => {
  const { drawing, bare, toggle } = await open(page);
  const places = placesIn(await bare())!;
  await press(page, "States");
  const chosen = rgbOf(STATES.selected);
  await expect
    .poll(
      async () =>
        search(await pixels(drawing)).find(
          (it) => String(it) === String(chosen),
        ).count,
    )
    .toBeGreaterThan(100);
  await atRest(page, async () => String(await drawing.screenshot()));
  const before = { ...(await picture(drawing)), places };
  await toggle();
  await expectStrokes(drawing, before, ["usual", "dashed", "curved", "thin"], {
    usual: { colour: STATES.selected },
    dashed: { colour: STATES.hovered },
    curved: { colour: STATES.muted },
  });
  // Also the name of the short line, on which both have no room
  const isName = (colour: Rgb) => String(colour) === String(NAME);
  await expect
    .poll(async () => {
      const marked = await picture(drawing);
      return changedIn([before, marked]).filter(({ x, y }) =>
        isName(before.at(x, y)),
      ).length;
    })
    .toBe(0);
});

test("a line that is hidden, or whose node is, takes its strokes with it, and the others keep theirs", async ({
  page,
}) => {
  const { drawing, bare, toggle } = await open(page);
  const before = await bare();
  const placeOf = placesIn(before)!;
  await toggle();
  await expectStrokes(drawing, before, ["usual", "wide", "curved"]);
  await press(page, "Hide");
  await expect(drawing).toHaveAccessibleName(/^Marks: 1[0-9] nodes/);
  // Around where the strokes of each were, up to its node
  const left = async () => {
    const shown = await picture(drawing);
    const ground = String(shown.at(5, 5));
    return (["usual", "wide"] as const).filter((name) => {
      const { x, y } = placeOf(LINES[name].to);
      return Array.from({ length: 41 * 41 }, (_, i) =>
        shown.at(x - 65 + (i % 41), y - 20 + Math.floor(i / 41)),
      ).some((colour) => String(colour) !== ground);
    });
  };
  await expect.poll(left).toEqual([]);
  await expectStrokes(drawing, before, ["curved", "dashed"]);
});

test("the strokes go with a node that is dragged, before it is let go", async ({
  page,
}) => {
  const { drawing, bare, toggle } = await open(page);
  const from = placesIn(await bare())!(LINES.usual.to);
  const box = (await drawing.boundingBox())!;
  const to: Spot = { x: from.x - 90, y: from.y + 45 };
  const move = (at: Spot) =>
    page.mouse.move(box.x + at.x, box.y + at.y, { steps: 5 });
  await move(from);
  await page.mouse.down();
  await move({ x: from.x - 1, y: from.y + 1 });
  await move(to);
  const before = await bare();
  // On its way back, still held, the marks come, and then it is moved to where it was
  await move({ x: from.x - 20, y: from.y + 10 });
  await toggle();
  await expect
    .poll(async () => search(await pixels(drawing)).at(to.x, to.y))
    .toEqual([255, 255, 255]);
  await move(to);
  await expectStrokes(drawing, before, ["usual"], { usual: { to } });
  await page.mouse.up();
});

interface InPage {
  graph: {
    toPng(options: object): Promise<Blob>;
    zoomIn(): void;
    zoomOut(): void;
  };
}
const zoom = (page: Page, way: "zoomIn" | "zoomOut") =>
  page.evaluate((way) => (window as unknown as InPage).graph[way](), way);

test("closer the strokes are as large as before, near the arrow head still", async ({
  page,
}) => {
  const { drawing, bare, toggle } = await open(page);
  const first = await bare();
  const whole = placesIn(first)!;
  const long = (placeOf = whole) =>
    placeOf(LINES.covered.to).x - placeOf(LINES.covered.from).x;
  const share = async () => {
    const now = placesIn(await picture(drawing));
    return now ? long(now) / long() : 0;
  };
  await zoom(page, "zoomIn");
  await expect.poll(share).toBeGreaterThan(1.2);
  const before = await bare();
  await zoom(page, "zoomOut");
  await expect.poll(share).toBeLessThan(1.05);
  await toggle();
  await expectStrokes(drawing, first, ["wide"]);
  await zoom(page, "zoomIn");
  await expectStrokes(drawing, before, ["wide", "curved"]);
});

async function taken(page: Page, options: { whole: boolean; scale: number }) {
  const base64 = await page.evaluate(async (options) => {
    const blob = await (window as unknown as InPage).graph.toPng(options);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }, options);
  return seenAt(search(await decode(page, base64)), options.scale);
}

for (const [what, options, names] of [
  ["the view", { whole: false, scale: 1 }, ["wide", "curved"]],
  ["the whole graph at twice the size", { whole: true, scale: 2 }, OPEN],
] as const)
  test(`a picture of ${what} has the strokes`, async ({ page }) => {
    const { bare, toggle } = await open(page);
    // Closer, where the view is not the whole graph
    await zoom(page, "zoomIn");
    await bare();
    const before = await taken(page, options);
    await toggle();
    await expect
      .poll(async () => {
        const marked = await taken(page, options);
        return names.flatMap((name) => faultsOf(name, [before, marked]));
      })
      .toEqual([]);
  });

test("on a dark ground the strokes have the line's colour for it", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const { drawing, bare, toggle, errors } = await open(page);
  const before = await bare();
  await toggle();
  await expectStrokes(drawing, before, ["usual", "thin"], {
    usual: { colour: ON_DARK },
  });
  expect(errors).toEqual([]);
});

test.describe("on a screen with two pixels to one of the page", () => {
  test.use({ deviceScaleFactor: 2 });
  test("a mark that is given later has its strokes on the lines", async ({
    page,
  }) => {
    const { drawing, bare, toggle, errors } = await open(page);
    const before = await bare();
    await toggle();
    await expectStrokes(drawing, before, ["thin", "usual", "wide"]);
    expect(errors).toEqual([]);
  });
});

// Where they come together no line can be told from another, nor whose strokes there are
for (const layout of ["hierarchy", "radial"])
  test(`struck lines that come together before they end at one node each have strokes at their other end (${layout})`, async ({
    page,
  }) => {
    await page.goto(`/?case=marks-joined&layout=${layout}`);
    const drawing = page.getByRole("img", { name: /^Joined: / });
    await expect(drawing).toHaveAttribute("aria-busy", "false");
    const colours = {
      a: [208, 0, 0],
      b: [0, 0, 208],
      c: [0, 160, 0],
      d: [208, 0, 208],
      e: [0, 160, 160],
    } satisfies Record<string, Rgb>;
    const ids = Object.keys(colours) as (keyof typeof colours)[];
    const places = () => spots(drawing, colours, ids);
    await expect.poll(async () => Object.keys(await places())).toEqual(ids);
    const nodes = await atRest(page, places);
    const before = await picture(drawing);
    await press(page, "Marks");
    await expect
      .poll(async () => {
        const changed = changedIn([before, await picture(drawing)]);
        return ids.filter(
          (id) =>
            changed.filter(
              ({ x, y }) => Math.hypot(x - nodes[id]!.x, y - nodes[id]!.y) < 40,
            ).length >= 20,
        );
      })
      .toEqual(ids);
  });
