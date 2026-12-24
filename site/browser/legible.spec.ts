// How large nodes, borders and edges are drawn, and how close the view comes, read from the drawing's pixels. The
// page's middle node stands in the middle of the drawing; how far the node below it is tells how close the view is.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  drag,
  picture,
  settle,
  spots as spotsOf,
  watch,
  type Picture,
  type Rgb,
  type Spot,
} from "./page.ts";

const COLOURS = {
  middle: [208, 0, 0],
  below: [128, 128, 0],
  far: [200, 100, 0],
} satisfies Record<string, Rgb>;
type Id = keyof typeof COLOURS;

const STEP = 1.5;
// Of a node without a size of its own; with room, neighbours are 2.5 times that apart
const DIAMETER = 20;
const ROOM = 2.5 * DIAMETER;
// What the library's soft edge takes of a node's width, in ink
const SOFT = 0.8;
// Between neighbours at the closest view
const CLOSE = 160;

// How much of a pixel is not white: nothing on the page has any blue
const ink = ([, , blue]: Rgb) => (255 - blue) / 255;
// How much of it is the middle node's green border, of what else is red or white
const green = (colour: Rgb) =>
  ink(colour) - (colour[0] - 255 * (1 - ink(colour))) / 208;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

// The pixels of a row, this far to either side of a point
const row = (shown: Picture, { x, y }: Spot, reach: number) =>
  Array.from({ length: 2 * reach }, (_, i) => shown.at(x - reach + i, y));

const spots = (drawing: Locator, ids: Id[]) => spotsOf(drawing, COLOURS, ids);

// The middle node, its border and its edge, in pixels across
async function sizes(drawing: Locator) {
  const shown = await picture(drawing);
  const at = { x: shown.width / 2, y: shown.height / 2 };
  const across = row(shown, at, 30);
  return {
    node: sum(across.map(ink)),
    border: sum(across.map(green)) / 2,
    // Beyond the node at its full size
    edge: sum(row(shown, { x: at.x, y: at.y - 30 }, 10).map(ink)),
  };
}

// What of the middle is not within a pixel of its size times `share`
async function off(drawing: Locator, share: number) {
  const { node, border, edge } = await sizes(drawing);
  const wanted = {
    node: 40 * share - SOFT,
    border: 6 * share,
    edge: 6 * share,
  };
  return Object.entries({ node, border, edge })
    .filter(([of, is]) => Math.abs(is - wanted[of as "node"]) > 1)
    .map(([of, is]) => `${of} ${is.toFixed(1)}`);
}

// How wide the node below the middle, or the one far above it, is drawn
async function diameter(drawing: Locator, id: Id) {
  const at = (await spots(drawing, [id]))[id];
  return at ? sum(row(await picture(drawing), at, 14).map(ink)) : 0;
}

const middleOf = async (drawing: Locator) =>
  (await drawing.boundingBox())!.height / 2;

// From the middle node to the one below it; not a number while that is not in view. As a dot the middle one is not
// found by its colour, but then the view has not moved from it
async function apart(drawing: Locator) {
  const { middle, below } = await spots(drawing, ["middle", "below"]);
  return below
    ? below.y - (middle?.y ?? (await middleOf(drawing)))
    : Number.NaN;
}

async function open(page: Page, query: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Sizes: / });
  // Longer than usual: on a loaded machine Chromium, which draws in software here, once took 5 s for its first picture
  // In the large graph the dots are so small, when it is whole, that not every one has its colour to the eye of every
  // engine
  const seen: Id[] = query === "legible-large" ? ["far"] : ["below", "far"];
  await expect
    .poll(async () => Object.keys(await spots(drawing, seen)), {
      timeout: 20_000,
    })
    .toEqual(seen);
  const { far } = await spots(drawing, ["far"]);
  const rows = { "legible-small": 1, "legible-middle": 8 }[query] ?? 12;
  return { drawing, errors, home: ((await middleOf(drawing)) - far!.y) / rows };
}

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

async function steps(page: Page, count: number) {
  for (let step = 0; step < Math.abs(count); step += 1)
    await press(page, count > 0 ? "Closer" : "Further");
}

// At least about four fifths of its size, and no more than that; and a dot of 2 to 3 px of radius
const LARGE = [0.8 * DIAMETER - 2, DIAMETER] as const;
const DOT = [2.2, 6] as const;
const FULL = [DIAMETER - 2, DIAMETER] as const;
// Waits until what is read lies between two bounds; a failure tells what it was instead
const lies = (
  read: () => Promise<number>,
  [least, most]: readonly [number, number],
  timeout = 5000,
) =>
  expect
    .poll(
      async () => {
        const now = await read();
        return now >= least && now <= most ? "as it should" : now;
      },
      { timeout },
    )
    .toBe("as it should");
const drawnAs = (drawing: Locator, id: Id, bounds: readonly [number, number]) =>
  lies(() => diameter(drawing, id), bounds);
const isApart = (drawing: Locator, wanted: number) =>
  lies(() => apart(drawing), [wanted - 3, wanted + 3]);

test.beforeEach(() => test.slow());

test("a small graph's nodes, borders and edges have their size at every zoom", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "legible-small");
  await expect.poll(() => off(drawing, 1)).toEqual([]);
  let at = 0;
  // Closer only: further out, neighbours of a small graph, which is not enlarged when whole, lack the room for their size
  for (const next of [1]) {
    await steps(page, next - at);
    at = next;
    await isApart(drawing, home * STEP ** at);
    await expect.poll(() => off(drawing, 1)).toEqual([]);
  }
  // A twentieth of the whole, where no other node is in view
  await steps(page, 7);
  await expect.poll(() => apart(drawing)).toBeNaN();
  await expect.poll(() => off(drawing, 1)).toEqual([]);
  expect(errors).toEqual([]);
});

test("a large graph's nodes, borders and edges grow together as one comes closer, until they have their size", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "legible-large");
  expect(home).toBeLessThan(ROOM / 5);
  let at = 0;
  for (const next of [2, 4, 6]) {
    await steps(page, next - at);
    at = next;
    const between = home * STEP ** at;
    await isApart(drawing, between);
    await expect
      .poll(() => off(drawing, Math.min(1, between / ROOM)))
      .toEqual([]);
  }
  await steps(page, 6);
  await isApart(drawing, CLOSE);
  await expect.poll(() => off(drawing, 1)).toEqual([]);
  // Nor is a node that was a dot any larger than its size
  await drawnAs(drawing, "below", FULL);
  expect(errors).toEqual([]);
});

test("in a crowd a node is a dot and an edge a thin line that still shows", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "legible-middle");
  await drawnAs(drawing, "far", DOT);
  // An edge of the usual width, halfway between two dots. A line of half a pixel covers less than that
  const { far } = await spots(drawing, ["far"]);
  const line = async () =>
    sum(
      row(await picture(drawing), { x: far!.x, y: far!.y - 25 }, 10).map(ink),
    );
  await lies(line, [0.25, 1.2]);
  expect(errors).toEqual([]);
});

test("a dot is clicked where it is, not its neighbour", async ({ page }) => {
  const { drawing, errors } = await open(page, "legible-middle");
  const { far } = await spots(drawing, ["far"]);
  await drawing.click({ position: far! });
  await expect(
    page.getByRole("list", { name: "Events" }).getByRole("listitem"),
  ).toHaveText(["click far"]);
  expect(errors).toEqual([]);
});

test("a dot under the pointer is drawn large, until the pointer leaves it", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "legible-middle");
  const { far } = await spots(drawing, ["far"]);
  await drawnAs(drawing, "far", DOT);
  await drawing.hover({ position: far! });
  await drawnAs(drawing, "far", LARGE);
  await drawing.hover({ position: { x: 5, y: 370 } });
  await drawnAs(drawing, "far", DOT);
  expect(errors).toEqual([]);
});

for (const [state, begin, end] of [
  ["selected", "Select below", "Select nothing"],
  ["in the spotlight", "Spotlight below", "No spotlight"],
]) {
  test(`a node ${state} is drawn large in a crowd, and at its size when the view comes closer`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, "legible-middle");
    await drawnAs(drawing, "below", DOT);
    await press(page, begin);
    await drawnAs(drawing, "below", LARGE);
    await steps(page, 4);
    await drawnAs(drawing, "below", LARGE);
    // As far as the node below stays in view
    await steps(page, 3);
    await drawnAs(drawing, "below", FULL);
    await press(page, "All of it");
    await drawnAs(drawing, "below", LARGE);
    await press(page, end);
    await drawnAs(drawing, "below", DOT);
    expect(errors).toEqual([]);
  });
}

const ways: Record<string, (page: Page, drawing: Locator) => Promise<unknown>> =
  {
    "the wheel": async (page, drawing) => {
      const { width, height } = (await drawing.boundingBox())!;
      await drawing.hover({ position: { x: width / 2, y: height / 2 } });
      await page.mouse.wheel(0, -100);
    },
    "the button": (page) => press(page, "Closer"),
    "the plus key": async (page) => {
      await page.getByRole("application").getByRole("button").focus();
      await page.keyboard.press("+");
    },
    "zoomIn()": (page) => press(page, "Call zoomIn()"),
  };
for (const [name, act] of Object.entries(ways))
  test(`${name} comes closer to a large graph until neighbours are about 160 px apart`, async ({
    page,
  }) => {
    const { drawing, errors, home } = await open(page, "legible-large");
    // Closer than a twentieth of the whole
    expect(home * 20).toBeLessThan(0.9 * CLOSE);
    // Several at a time: a look at the drawing takes most of a second where it is drawn in software
    const again = async () => {
      for (let times = 0; times < 4; times += 1) await act(page, drawing);
      return atRest(page, () => apart(drawing));
    };
    await lies(again, [CLOSE - 3, CLOSE + 3], 15_000);
    // And no closer
    await again();
    await isApart(drawing, CLOSE);
    expect(errors).toEqual([]);
  });

test("a graph that thins out does not move a view that is closer than it now allows, nor does a pan; the way back in ends sooner", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "legible-large");
  await steps(page, 12);
  const is = (wanted: number) => isApart(drawing, wanted);
  await is(CLOSE);
  const before = await atRest(page, () => spots(drawing, ["middle", "below"]));
  await press(page, "Thin out");
  await expect(drawing).toHaveAccessibleName(/^Sizes: 122 nodes/);
  await settle(page);
  await expect.poll(() => spots(drawing, ["middle", "below"])).toEqual(before);
  await drag(page, drawing, { x: 12, y: 0 });
  await expect
    .poll(async () => (await spots(drawing, ["middle"])).middle?.x)
    .toBeGreaterThan(before.middle!.x + 5);
  await is(CLOSE);
  await steps(page, 1);
  await atRest(page, () => apart(drawing));
  await is(CLOSE);
  await steps(page, -1);
  await is(CLOSE / STEP);
  await steps(page, -3);
  await is(CLOSE / STEP ** 4);
  await steps(page, 8);
  await is(20 * home);
  expect(errors).toEqual([]);
});

for (const query of ["legible-middle"])
  test(`nodes are drawn larger when their neighbours go, and as dots when those come back (?case=${query})`, async ({
    page,
  }) => {
    const { drawing, errors, home } = await open(page, query);
    await drawnAs(drawing, "far", DOT);
    await press(page, "Thin out");
    // Every second is left
    await settle(page);
    const across = (DIAMETER * 2 * home) / ROOM - SOFT;
    await drawnAs(drawing, "far", [across - 1, across + 1]);
    await press(page, "Fill");
    await drawnAs(drawing, "far", DOT);
    expect(errors).toEqual([]);
  });

test("the graph can be another one, without the selected or the hovered node, and be zoomed after that", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "legible-middle");
  const { far } = await spots(drawing, ["far"]);
  await drawing.hover({ position: far! });
  await drawnAs(drawing, "far", LARGE);
  // By script, so that the pointer stays where it is. Selected only now: the border of a selected node mixes with its
  // node to colours like that of the hovered one
  await page
    .getByRole("button", { name: "Select below" })
    .dispatchEvent("click");
  await page
    .getByRole("button", { name: "Another graph" })
    .dispatchEvent("click");
  await expect(drawing).toHaveAccessibleName(/^Sizes: 9 nodes/);
  for (const name of ["Closer", "Further"])
    await page.getByRole("button", { name }).dispatchEvent("click");
  await settle(page);
  expect(errors).toEqual([]);
});

test("the button over the current node is 24 px over a dot, and larger than a node of full size", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "legible-large");
  const button = page.getByRole("application").getByRole("button");
  await button.focus();
  const side = async () => (await button.boundingBox())!.width;
  await expect.poll(side).toBeCloseTo(24, 1);
  await steps(page, 12);
  await isApart(drawing, CLOSE);
  // The node's 40 px, and 5 on each side
  await expect.poll(side).toBeCloseTo(50, 1);
  expect(errors).toEqual([]);
});

test("the button goes around a selected node in a crowd as large as that is drawn", async ({
  page,
}) => {
  const { errors } = await open(page, "legible-large");
  await press(page, "Select below");
  const button = page.getByRole("application").getByRole("button");
  await button.focus();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  // At least about four fifths of its 20 px, and 5 on each side
  await lies(async () => (await button.boundingBox())!.width, [25, 30]);
  expect(errors).toEqual([]);
});
