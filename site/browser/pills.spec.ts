// The ground of a name with labels="pills", as it is seen: its colours against each other, against the drawing and the
// letters, on a page of synthetic data (src/Pills.svelte). Only relations of colours are held.
import { expect, test, type Page } from "@playwright/test";
import {
  contrast,
  decode,
  pixels,
  search,
  settle,
  watch,
  type Pixels,
  type Rgb,
} from "./page.ts";

test.use({ deviceScaleFactor: 2 });

// The nodes of the page from the top down, by their places: the sixth is yellow
const [BLUE, RED, BLUE_TOO, WHITE, BLACK] = [0, 1, 2, 3, 4];
const [HALF_RED, GREEN] = [6, 7];
const COUNT = 8;

const INK: Rgb = [31, 41, 55];
const PAPER: Rgb = [255, 255, 255];
const NAVY: Rgb = [0, 64, 128];
const SUN: Rgb = [255, 224, 0];
const LIME: Rgb = [0, 255, 0];
const DARK_INK: Rgb = [0, 0, 0];

// Two colours that are told apart, and two that are one, by the distance of their channels
const apart = (a: Rgb, b: Rgb) => Math.hypot(...a.map((v, i) => v - b[i]));
const SEEN = 6;
const SAME = 24;

const drawingOf = (page: Page) => page.getByRole("img", { name: /^Pills: / });

async function open(page: Page, query = "") {
  const watched = watch(page);
  await page.goto(`/?case=${query || "pills"}`);
  await expect(drawingOf(page)).toHaveAttribute("aria-busy", "false");
  // Read before the first screenshot, which in WebKit raises a violation of its own
  await expect.poll(watched.violations).toEqual([]);
  await settle(page);
  return watched;
}

// The boxes of what is written on the canvas of the names, from the top down, in pixels of the screen
function boxes(page: Page) {
  return drawingOf(page)
    .locator("canvas.skg-labels")
    .evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const { data } = canvas
        .getContext("2d")!
        .getImageData(0, 0, width, height);
      const found: { left: number; right: number; top: number; end: number }[] =
        [];
      let open: (typeof found)[number] | undefined;
      for (let y = 0; y < height; y += 1) {
        let [left, right] = [width, -1];
        for (let x = 0; x < width; x += 1)
          if (data[(y * width + x) * 4 + 3] > 8) {
            left = Math.min(left, x);
            right = x;
          }
        if (right < 0) open = undefined;
        else if (open) {
          open.left = Math.min(open.left, left);
          open.right = Math.max(open.right, right);
          open.end = y;
        } else found.push((open = { left, right, top: y, end: y }));
      }
      return found;
    });
}

type Box = Awaited<ReturnType<typeof boxes>>[number];

// Of a pill in a picture of the drawing: the drawing's colour, the ground between the border and the letters, the
// border, and how many pixels inside are of a colour
function pillIn(shown: ReturnType<typeof search>, box: Box) {
  const drawing = shown.at(2, 2);
  const row = Math.round((box.top + box.end) / 2);
  const edge = [0, 1, 2].map((x) => shown.at(box.left + x, row));
  const border = edge.sort((a, b) => apart(b, drawing) - apart(a, drawing))[0];
  const lettersIn = (colour: Rgb) => {
    let count = 0;
    for (let y = box.top + 4; y <= box.end - 4; y += 1)
      for (let x = box.left + 6; x <= box.right - 6; x += 1)
        if (apart(shown.at(x, y), colour) <= SAME) count += 1;
    return count;
  };
  return { drawing, ground: shown.at(box.left + 4, row), border, lettersIn };
}

async function pillsIn(page: Page, shot?: Pixels) {
  const found = await boxes(page);
  const shown = search(shot ?? (await pixels(drawingOf(page), "device")));
  return found.map((box) => pillIn(shown, box));
}
type Pill = Awaited<ReturnType<typeof pillsIn>>[number];

// Fewer pixels than this are no letters
const LETTERS = 40;

// What is wrong with the pills at rest, each with its letters in `ink`; nothing where all have a ground that is seen
async function faults(page: Page, ink: Rgb, shot?: Pixels) {
  const pills = await pillsIn(page, shot);
  const of = ({ ground, drawing, lettersIn }: Pill, i: number) => [
    ...(apart(ground, drawing) > SEEN ? [] : [`${i}: no ground is seen`]),
    ...(contrast(ink, ground) >= 4.5 ? [] : [`${i}: letters below 4.5`]),
    ...(lettersIn(ink) > LETTERS ? [] : [`${i}: letters not in their colour`]),
  ];
  return [
    ...(pills.length === COUNT ? [] : [`${pills.length} pills`]),
    ...pills.flatMap(of),
  ];
}

// By which a colour has more of red, green or blue than the drawing under it
const HUES = {
  red: ([r, g, b]: Rgb) => r - (g + b) / 2,
  green: ([r, g, b]: Rgb) => g - (r + b) / 2,
  blue: ([r, g, b]: Rgb) => b - (r + g) / 2,
};
const towards = (colour: Rgb, drawing: Rgb, hue: keyof typeof HUES) =>
  HUES[hue](colour) - HUES[hue](drawing) > SEEN;

async function tints(page: Page) {
  const pills = await pillsIn(page);
  if (pills.length !== COUNT) return `${pills.length} pills`;
  const hued = (i: number, hue: keyof typeof HUES) => {
    const { ground, border, drawing } = pills[i];
    return towards(ground, drawing, hue) && towards(border, drawing, hue);
  };
  const further = [BLUE, RED, BLUE_TOO, HALF_RED, GREEN].every((i) => {
    const { ground, border, drawing } = pills[i];
    return apart(border, drawing) > apart(ground, drawing) + SEEN;
  });
  return {
    blue: hued(BLUE, "blue"),
    redByItsType: hued(RED, "red"),
    green: hued(GREEN, "green"),
    halfRed: hued(HALF_RED, "red"),
    sameColourSameGround:
      apart(pills[BLUE].ground, pills[BLUE_TOO].ground) <= 2,
    otherColourOtherGround: apart(pills[BLUE].ground, pills[RED].ground) > SEEN,
    borderFurtherThanGround: further,
  };
}
const TINTED = {
  blue: true,
  redByItsType: true,
  green: true,
  halfRed: true,
  sameColourSameGround: true,
  otherColourOtherGround: true,
  borderFurtherThanGround: true,
};

for (const scheme of ["light", "dark"])
  test(`on a ${scheme} page a pill is tinted with the colour of its node, and has a border of that colour that stands out more`, async ({
    page,
  }) => {
    const { errors } = await open(page, `pills&scheme=${scheme}`);
    await expect.poll(() => tints(page)).toEqual(TINTED);
    expect(errors).toEqual([]);
  });

for (const [scheme, set, ink] of [
  ["light", "", INK],
  ["dark", "", PAPER],
  ["light", "pills-orange-label", [160, 64, 0]],
  ["light", "pills-night", PAPER],
] as const)
  test(`every pill is seen and its letters are read at 4.5 to 1 at least, for every colour of a node: ${scheme} ${set}`, async ({
    page,
  }) => {
    await open(page, `pills&scheme=${scheme}&set=${set}`);
    await expect.poll(() => faults(page, ink)).toEqual([]);
  });

// A label colour that has little more than the letters need, and one that has less, on the drawing itself
for (const [set, ink] of [
  ["pills-grey-label", [117, 117, 117]],
  ["pills-pale-label", [153, 153, 153]],
] as const)
  test(`with a weak label colour a pill's ground gives way, and the letters are read no worse than the drawing allows: ${set}`, async ({
    page,
  }) => {
    await open(page, `pills&set=${set}`);
    const worse = async () => {
      const pills = await pillsIn(page);
      if (pills.length !== COUNT) return `${pills.length} pills`;
      return pills.flatMap(({ ground, drawing, lettersIn }, i) => {
        const least = Math.min(4.5, contrast(ink, drawing) - 0.02);
        const isRead = contrast(ink, ground) >= least;
        return isRead && lettersIn(ink) > LETTERS
          ? []
          : [`${i}: ${contrast(ink, ground).toFixed(2)}`];
      });
    };
    await expect.poll(worse).toEqual([]);
  });

for (const [scheme, set, unseen] of [
  ["light", "pills-orange-label", WHITE],
  ["dark", "pills-peach-label", BLACK],
] as const)
  test(`where a node's tint would not be seen on a ${scheme} page, its pill has a quiet grey of the labels' colour`, async ({
    page,
  }) => {
    await open(page, `pills&scheme=${scheme}&set=${set}`);
    const grey = async () => {
      const pill = (await pillsIn(page))[unseen];
      const { ground, drawing } = pill;
      return {
        seen: apart(ground, drawing) > SEEN,
        quiet: contrast(ground, drawing) < 2,
        // The labels are orange or peach: more red than blue, more so than the drawing
        ofTheLabels: ground[0] - ground[2] > drawing[0] - drawing[2] + 3,
      };
    };
    await expect
      .poll(grey)
      .toEqual({ seen: true, quiet: true, ofTheLabels: true });
  });

// How a pill looks: turned round, soft, or with nothing that is seen
const lookOf = (
  { ground, drawing, lettersIn }: Pill,
  ink: Rgb,
): "turned round" | "soft" | "bare" => {
  if (apart(ground, ink) <= SAME && lettersIn(drawing) > LETTERS)
    return "turned round";
  const isSoft = apart(ground, drawing) > SEEN && lettersIn(ink) > LETTERS;
  return isSoft ? "soft" : "bare";
};
const looks = async (page: Page) =>
  (await pillsIn(page)).map((pill) => lookOf(pill, INK));

test("the pill of a selected node is turned round, ground in the labels' colour and letters in the drawing's, and the others stay soft", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Select the second" }).click();
  await expect
    .poll(() => looks(page))
    .toEqual(
      Array.from({ length: COUNT }, (_, i) =>
        i === RED ? "turned round" : "soft",
      ),
    );
});

test("the pill of a neighbour of a spotlit node stays soft", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Spotlight the second" }).click();
  // The two that are not muted have their names, the neighbour first
  await expect
    .poll(async () => {
      const all = await looks(page);
      return [all.length, all[BLUE]];
    })
    .toEqual([2, "soft"]);
});

const toggle = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

// The grounds of all pills that are another colour than `ground`, or whose letters are not in `ink`
const unlikeTheToken = async (page: Page, ground: Rgb, ink: Rgb) => {
  const pills = await pillsIn(page);
  if (pills.length !== COUNT) return `${pills.length} pills`;
  return pills.flatMap((pill, i) =>
    apart(pill.ground, ground) <= SAME && pill.lettersIn(ink) > LETTERS
      ? []
      : [`${i}: ${String(pill.ground)}`],
  );
};

for (const [where, query, name] of [
  ["on the graph", "pills", "pills-on-graph"],
  ["on what is around it", "pills", "pills-navy"],
  ["in a shadow root", "pills-shadow", "pills-navy"],
] as const)
  test(`--skg-pill set ${where} gives all pills its ground at once, with white letters on a dark one, and takes it back`, async ({
    page,
  }) => {
    await open(page, query);
    await toggle(page, name);
    await expect.poll(() => unlikeTheToken(page, NAVY, PAPER)).toEqual([]);
    await toggle(page, name);
    await expect.poll(() => tints(page)).toEqual(TINTED);
  });

test("on a light ground of --skg-pill the letters are black, and --skg-pill-text gives them its colour", async ({
  page,
}) => {
  await open(page);
  await toggle(page, "pills-sun");
  await expect.poll(() => unlikeTheToken(page, SUN, DARK_INK)).toEqual([]);
  await toggle(page, "pills-sun");
  await toggle(page, "pills-navy");
  await toggle(page, "pills-lime");
  await expect.poll(() => unlikeTheToken(page, NAVY, LIME)).toEqual([]);
});

test("--skg-pill-text alone gives the letters its colour, on grounds that stay tinted", async ({
  page,
}) => {
  await open(page, "pills&set=pills-night");
  await toggle(page, "pills-lime");
  await expect.poll(() => faults(page, LIME)).toEqual([]);
});

test("pills follow the page's scheme, --skg-label and --skg-drawing while the graph is open", async ({
  page,
}) => {
  await open(page);
  await expect.poll(() => faults(page, INK)).toEqual([]);
  await toggle(page, "Dark page");
  await expect.poll(() => faults(page, PAPER)).toEqual([]);
  await toggle(page, "pills-peach-label");
  await expect.poll(() => faults(page, [255, 192, 128])).toEqual([]);
  await toggle(page, "pills-peach-label");
  await toggle(page, "pills-night");
  await expect.poll(() => faults(page, PAPER)).toEqual([]);
});

test("on a transparent drawing the pills are seen and read against the ground that the labels' colour calls for", async ({
  page,
}) => {
  // A light page, so that what is under the drawing is what a dark label calls for
  await open(page, "pills&set=pills-clear,pills-ink-label");
  await expect.poll(() => faults(page, INK)).toEqual([]);
});

// The picture that toPng() gives, over `under` where it lets through what is under it
async function picture(
  page: Page,
  surface: boolean,
  under: Rgb,
  /** Set in the same step */
  pill = "",
) {
  const base64 = await page.evaluate(
    async ([surface, pill]) => {
      if (pill) document.documentElement.style.setProperty("--skg-pill", pill);
      const { graph } = window as unknown as {
        graph: { toPng(options: object): Promise<Blob> };
      };
      const blob = await graph.toPng({ scale: 2, surface });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(binary);
    },
    [surface, pill] as const,
  );
  const shot = await decode(page, base64);
  for (let i = 0; i < shot.data.length; i += 4) {
    const alpha = shot.data[i + 3] / 255;
    under.forEach((value, c) => {
      shot.data[i + c] = alpha * shot.data[i + c] + (1 - alpha) * value;
    });
  }
  return shot;
}

for (const surface of [true, false])
  test(`toPng ${surface ? "with" : "without"} the surface has the grounds of the pills as they are seen`, async ({
    page,
  }) => {
    await open(page);
    await expect.poll(() => faults(page, INK)).toEqual([]);
    const grounds = async (shot?: Pixels) =>
      (await pillsIn(page, shot)).map(({ ground }) => ground);
    const seen = await grounds();
    const taken = await grounds(await picture(page, surface, PAPER));
    expect(taken.filter((ground, i) => apart(ground, seen[i]) > 3)).toEqual([]);
  });

test("a picture asked for in the step in which the application gives pills another ground has that one", async ({
  page,
}) => {
  await open(page);
  await expect.poll(() => faults(page, INK)).toEqual([]);
  const shot = await picture(page, true, PAPER, "#004080");
  const grounds = (await pillsIn(page, shot)).map(({ ground }) => ground);
  expect(grounds.length).toBeGreaterThan(0);
  expect(grounds.filter((ground) => apart(ground, [0, 64, 128]) > 3)).toEqual(
    [],
  );
});

for (const [name, media] of [
  ["in print", { media: "print" }],
  ["in forced colours", { forcedColors: "active" }],
] as const)
  test(`${name} the pills are seen and read as on the screen`, async ({
    page,
  }) => {
    await open(page);
    await page.emulateMedia(media);
    await expect.poll(() => faults(page, INK)).toEqual([]);
  });
