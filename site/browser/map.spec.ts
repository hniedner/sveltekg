// The overview map over a graph. Where something is on it is read from its pixels and held against the pixels of the
// drawing itself: both show the same nodes, each in a colour of its own, so the nodes tell how one lies in the other.
// The colours of the nodes stand out little from white, there are no labels and no dark edges: in the light scheme what
// is dark on the map is the frame, or the map's own edge.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  contrast,
  decode,
  drag,
  frames,
  hold,
  picture,
  release,
  search,
  settle,
  slowClockAndFrames,
  spots as spotsOf,
  watch,
  withSoftwareWebGL2,
  withoutWebGL2,
  type Picture,
  type Rgb,
  type Spot,
} from "./page.ts";

const COLOURS = {
  a: [240, 160, 0],
  b: [0, 192, 192],
  c: [255, 112, 255],
  d: [112, 208, 0],
  e: [144, 168, 255],
  f: [255, 144, 128],
  added: [192, 160, 96],
} satisfies Record<string, Rgb>;
type Id = keyof typeof COLOURS;
type Spots = Partial<Record<Id, Spot>>;

const IDS = Object.keys(COLOURS) as Id[];
const FEW: Id[] = ["a", "b", "c", "d", "e", "f"];
const NAME = "Overview of the graph";
const LONG = { timeout: 60_000 };

const WHITE: Rgb = [255, 255, 255];
const isDark = (colour: Rgb) => contrast(colour, WHITE) >= 3;

const spots = (map: Locator, ids = IDS): Promise<Spots> =>
  spotsOf(map, COLOURS, ids);

// Those of the drawing that are whole in view, by more than their radius: of a node that is cut off the middle of what
// is left of it would be read
async function whole(drawing: Locator, ids = IDS): Promise<Spots> {
  const { width, height } = (await drawing.boundingBox())!;
  const inside = (at: number, side: number) => at > 14 && at < side - 14;
  return Object.fromEntries(
    Object.entries(await spots(drawing, ids)).filter(
      ([, { x, y }]) => inside(x, width) && inside(y, height),
    ),
  );
}
const mapOf = (page: Page) => page.getByRole("img", { name: NAME });
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).dispatchEvent("click");
const events = (page: Page) =>
  page.getByRole("list", { name: "Events" }).getByRole("listitem");

// How one picture of the graph lies in another: at one scale along both sides, and moved
interface Way {
  scale: number;
  x: number;
  y: number;
}
const go = ({ scale, x, y }: Way, at: Spot): Spot => ({
  x: x + scale * at.x,
  y: y + scale * at.y,
});

// By the two nodes in both that are the furthest from each other; without two of them no number
function way(from: Spots, to: Spots): Way {
  const both = IDS.filter((id) => from[id] && to[id]);
  const far = (a: Id, b: Id) =>
    Math.hypot(from[a]!.x - from[b]!.x, from[a]!.y - from[b]!.y);
  const [pair] = both
    .flatMap((a) => both.map((b) => [a, b] as const))
    .sort((one, two) => far(...two) - far(...one));
  if (!pair || pair[0] === pair[1]) return { scale: NaN, x: NaN, y: NaN };
  const [a, b] = pair;
  const scale =
    Math.hypot(to[a]!.x - to[b]!.x, to[a]!.y - to[b]!.y) / far(a, b);
  return {
    scale,
    x: to[a]!.x - scale * from[a]!.x,
    y: to[a]!.y - scale * from[a]!.y,
  };
}

// The nodes in one of the two that are not where the other has them, by more than 2 pixels of the map
function astray(drawn: Spots, dots: Spots): Id[] {
  const onto = way(drawn, dots);
  return IDS.filter((id) => {
    const [at, dot] = [drawn[id], dots[id]];
    if (!at && !dot) return false;
    if (!at || !dot) return true;
    const wanted = go(onto, at);
    return !(Math.hypot(wanted.x - dot.x, wanted.y - dot.y) <= 2);
  });
}

// The nodes that the drawing shows, once the map shows the same ones at the same places
const mapped = (drawing: Locator, map: Locator, ids: Id[], of = IDS) =>
  expect
    .poll(async () => {
      const drawn = await whole(drawing, of);
      return {
        ids: Object.keys(drawn),
        astray: astray(drawn, await spots(map, of)),
      };
    }, LONG)
    .toEqual({ ids, astray: [] });

// The nodes that are elsewhere than before, by more than 3 pixels
const moved = (now: Spots, before: Spots) =>
  IDS.filter((id) => {
    const [a, b] = [now[id], before[id]];
    return (a || b) && !(a && b && Math.hypot(a.x - b.x, a.y - b.y) <= 3);
  });

async function visit(page: Page, query: string) {
  const { errors, violations } = watch(page);
  // Not until all has loaded: WebKit counts what a test holds back
  await page.goto(`/?case=${query}`, { waitUntil: "domcontentloaded" });
  const drawing = page.getByRole("img", { name: /^Mapped: / });
  await expect(drawing).toBeVisible();
  return { drawing, map: mapOf(page), errors, violations };
}

// The map beside the drawing, both with all the nodes. `middle` is where the middle of the view is on the map, and
// `view` the corners of the view there, both by what the drawing shows
async function open(page: Page, query = "map-beside") {
  const opened = await visit(page, query);
  const { drawing, map } = opened;
  await expect(map).toBeVisible();
  await mapped(drawing, map, FEW);
  const home = await whole(drawing);
  const { width, height } = (await drawing.boundingBox())!;
  // The map holds the graph and the view together, so it is laid anew when the view goes beyond the graph
  const seen = async (...at: Spot[]) => {
    const onMap = way(home, await spots(map));
    const back = way(await whole(drawing), home);
    return at.map((one) => go(onMap, go(back, one)));
  };
  const mid = { x: width / 2, y: height / 2 };
  // The place of the graph at a point of the map, and that in the middle of the view, both as pixels of the first
  // picture. The map is laid anew when the view goes beyond the graph, so its own points do not stay
  const under = async (at: Spot) => go(way(await spots(map), home), at);
  const centre = async () => go(way(await whole(drawing), home), mid);
  return {
    ...opened,
    under,
    centre,
    home,
    middle: async () => (await seen({ x: width / 2, y: height / 2 }))[0],
    view: () => seen({ x: 0, y: 0 }, { x: width, y: height }),
  };
}

// Nothing glides: what is asked of the view is there with the next frame
const still = (page: Page) => page.emulateMedia({ reducedMotion: "reduce" });

// Both pictures begin with a whole pixel, and have one per pixel of the page
test.use({ viewport: { width: 1000, height: 620 }, deviceScaleFactor: 1 });

test("the map shows each node as a dot in its colour, at one scale along both sides, and the graph and the view together with a small margin", async ({
  page,
}) => {
  const { drawing, map, errors } = await visit(page, "map-beside");
  await expect(map).toBeVisible();
  await mapped(drawing, map, FEW);
  // The frame goes around what is in view, which holds the graph, and is what reaches furthest
  await expect
    .poll(async () => {
      const shown = await picture(map);
      const frame = shown.find(isDark);
      const [left, top] = [frame.left, frame.top];
      const right = shown.width - left - frame.width;
      const bottom = shown.height - top - frame.height;
      const dots = Object.values(await spots(map));
      return {
        clearOfTheEdge: Math.min(left, right, top, bottom) >= 4,
        // Along one side at least
        small: Math.min(left + right, top + bottom) <= 24,
        inTheMiddle: Math.abs(left - right) <= 3 && Math.abs(top - bottom) <= 3,
        holdsTheGraph: dots.every(
          ({ x, y }) =>
            x > left &&
            x < left + frame.width &&
            y > top &&
            y < top + frame.height,
        ),
      };
    })
    .toEqual({
      clearOfTheEdge: true,
      small: true,
      inTheMiddle: true,
      holdsTheGraph: true,
    });
  expect(errors).toEqual([]);
});

test("a node that is painted, muted, hidden, added or dragged is so on the map, also while it is dragged", async ({
  page,
}) => {
  await still(page);
  const { drawing, map, errors } = await open(page);
  await press(page, "Paint e");
  // In the colour that the added node has too
  await mapped(drawing, map, ["a", "b", "c", "d", "f", "added"]);
  // All the others are muted, in that colour too
  await press(page, "Spotlight a");
  await mapped(drawing, map, ["a", "added"]);
  await page.reload();
  await mapped(drawing, map, FEW);

  await press(page, "Hide c");
  await mapped(drawing, map, ["a", "b", "d", "e", "f"]);
  await press(page, "Add a node");
  await press(page, "All of it");
  const all: Id[] = ["a", "b", "d", "e", "f", "added"];
  await mapped(drawing, map, all);

  const before = await whole(drawing);
  const over = (await drawing.boundingBox())!;
  const at = { x: over.x + before.e!.x, y: over.y + before.e!.y };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x - 1, at.y - 1);
  await page.mouse.move(at.x - 90, at.y - 60, { steps: 5 });
  await expect
    .poll(async () => moved(await whole(drawing), before))
    .toEqual(["e"]);
  await mapped(drawing, map, all);
  await page.mouse.up();
  await mapped(drawing, map, all);
  expect(errors).toEqual([]);
});

test("while the graph settles the map goes with it, to the end", async ({
  page,
}) => {
  test.slow();
  // Its frames are held from the start: they run when the test lets them, so that both pictures are of the same one
  await page.addInitScript(slowClockAndFrames, true);
  const { drawing, map, errors } = await visit(page, "map-settle");
  await expect(map).toBeVisible();
  // The others of the tree are grey, and where they meet these there are colours in between
  const tree: Id[] = ["a", "b", "c", "d"];
  // In both pictures: at first some nodes lie so close that on the map one covers another
  await expect
    .poll(async () => {
      await frames(page, 2);
      return [await whole(drawing, tree), await spots(map, tree)].map(
        Object.keys,
      );
    }, LONG)
    .toEqual([tree, tree]);
  await mapped(drawing, map, tree, tree);
  const early = await spots(map, tree);
  await frames(page, 40);
  await expect(drawing).toHaveAttribute("aria-busy", "true");
  await mapped(drawing, map, tree, tree);
  await expect
    .poll(async () => moved(await spots(map, tree), early))
    .not.toEqual([]);
  await release(page);
  await expect(drawing).toHaveAttribute("aria-busy", "false", LONG);
  await mapped(drawing, map, tree, tree);
  expect(errors).toEqual([]);
});

// The sides of the frame that are more than 3 pixels from the sides of the view, or of the map where the view goes
// beyond it. The outermost 3 pixels of the map are not read: its own edge is there
async function frameOff(map: Locator, view: () => Promise<Spot[]>) {
  const shown = await picture(map);
  const { left, top, width, height } = shown.find(isDark);
  const [from, to] = await view();
  const within = (at: number, side: number) =>
    Math.max(3, Math.min(side - 3, at));
  const sides = {
    left: left - within(from.x, shown.width),
    top: top - within(from.y, shown.height),
    right: left + width - within(to.x, shown.width),
    bottom: top + height - within(to.y, shown.height),
  };
  return Object.entries(sides).filter(([, off]) => !(Math.abs(off) <= 3));
}

test("the frame on the map is what the view shows, and goes with a zoom and a pan", async ({
  page,
}) => {
  await still(page);
  const { drawing, map, home, view, errors } = await open(page);
  const framed = () => expect.poll(() => frameOff(map, view)).toEqual([]);
  await press(page, "Closer");
  await press(page, "Closer");
  await expect
    .poll(async () => moved(await whole(drawing), home))
    .not.toEqual([]);
  await framed();
  const zoomed = await whole(drawing);
  await drag(page, drawing, { x: -70, y: 40 });
  await expect
    .poll(async () => moved(await whole(drawing), zoomed))
    .not.toEqual([]);
  await atRest(page, () => whole(drawing));
  await framed();
  expect(errors).toEqual([]);
});

// The middle of the view comes to a place that `under` told, to the nearest 12 of the first picture's pixels, of which
// a pixel of the map holds several
const centredOn = (centre: () => Promise<Spot>, wanted: Spot) =>
  expect
    .poll(async () => {
      const at = await centre();
      return Math.hypot(at.x - wanted.x, at.y - wanted.y) <= 12 ? wanted : at;
    })
    .toEqual(wanted);

// How far the middle of the view is from a point of the map, to the nearest 2 of the map's pixels
const middleAt = (middle: () => Promise<Spot>, { x, y }: Spot) =>
  expect
    .poll(async () => {
      const at = await middle();
      return Math.hypot(at.x - x, at.y - y) <= 2
        ? "there"
        : `at ${at.x.toFixed()} ${at.y.toFixed()}`;
    })
    .toBe("there");

test("a press on the map puts the middle of the view there at once, a drag has it follow beyond the map's edge too, until it is let go", async ({
  page,
}) => {
  // The page's time stands still once paused, so a glide would go only as far as the test lets it
  await page.clock.install();
  const { map, middle, errors } = await open(page);
  await page.clock.pauseAt(Date.now() + 60_000);
  const { x, y, width, height } = (await map.boundingBox())!;
  const to = (at: Spot) => page.mouse.move(x + at.x, y + at.y, { steps: 4 });
  // Three frames
  const soon = () => page.clock.runFor(50);

  const pressed = { x: width * 0.35, y: height * 0.35 };
  await to(pressed);
  await page.mouse.down();
  await soon();
  await middleAt(middle, pressed);

  const dragged = { x: width * 0.6, y: height * 0.6 };
  await to(dragged);
  await soon();
  await middleAt(middle, dragged);

  const beyond = { x: width + 12, y: height * 0.4 };
  await to(beyond);
  await soon();
  await middleAt(middle, beyond);

  await page.mouse.up();
  await to(pressed);
  await page.clock.runFor(5000);
  await middleAt(middle, beyond);
  expect(errors).toEqual([]);
});

test("a press on the map while the graph settles leaves the view to the user: it does not go back to the whole graph", async ({
  page,
}) => {
  test.slow();
  await page.addInitScript(slowClockAndFrames);
  const { drawing, map } = await visit(page, "map-settle");
  await expect(map).toBeVisible();
  await hold(page);
  await expect(drawing).toHaveAttribute("aria-busy", "true");
  const { x, y, width, height } = (await map.boundingBox())!;
  await page.mouse.move(x + width / 4, y + height / 4);
  await page.mouse.down();
  await page.mouse.up();
  await release(page);
  await expect(drawing).toHaveAttribute("aria-busy", "false", LONG);
  const left = await atRest(page, () => whole(drawing));
  await press(page, "All of it");
  await expect
    .poll(async () => moved(await whole(drawing), left))
    .not.toEqual([]);
});

test("the secondary button on the map moves nothing", async ({ page }) => {
  await still(page);
  const { drawing, map, home, under, centre } = await open(page);
  const { x, y, width, height } = (await map.boundingBox())!;
  const at = { x: width / 4, y: height / 4 };
  await page.mouse.move(x + at.x, y + at.y);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(x + at.x + 20, y + at.y + 10, { steps: 4 });
  await page.mouse.up({ button: "right" });
  await atRest(page, () => whole(drawing));
  await expect.poll(async () => moved(await whole(drawing), home)).toEqual([]);
  // The browser's own menu, where it has opened. Then a press that does move the view
  await page.keyboard.press("Escape");
  const target = await under(at);
  await map.click({ position: at });
  await centredOn(centre, target);
});

test.describe("with a touch screen", () => {
  test.use({ hasTouch: true });

  test("a tap on the map puts the middle of the view there, and a finger on it does not scroll the page", async ({
    page,
  }) => {
    await still(page);
    const { map, under, centre } = await open(page);
    const { width, height } = (await map.boundingBox())!;
    const at = { x: width / 4, y: height / 4 };
    const target = await under(at);
    await map.tap({ position: at });
    await centredOn(centre, target);
    // What a browser asks before it scrolls, of what is under the finger and of all around that: no engine lets a
    // test move a finger as a hand does in all three
    await expect
      .poll(() =>
        map.evaluate((element) => {
          const { left, top, width, height } = element.getBoundingClientRect();
          const under = document.elementFromPoint(
            left + width / 2,
            top + height / 2,
          );
          for (let it = under; it; it = it.parentElement)
            if (getComputedStyle(it).touchAction === "none") return "stays";
          return "scrolls";
        }),
      )
      .toBe("stays");
  });
});

test("the map takes no focus, from the pointer or the keyboard, and leaves it where it is", async ({
  page,
  browserName,
}) => {
  await still(page);
  const { map, under, centre } = await open(page);
  const { width, height } = (await map.boundingBox())!;
  // The drawing's one stop, after which the text comes next
  const node = page.getByRole("application").getByRole("button");
  await node.focus();
  const at = { x: width / 4, y: height / 4 };
  const target = await under(at);
  await map.click({ position: at });
  await centredOn(centre, target);
  await expect(node).toBeFocused();
  // WebKit, as Safari, takes Tab to every control only with Alt
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(page.getByText(/^Graph as text/)).toBeFocused();
});

test("the map lies over the drawing, and a press on it is no click, double click, drag or menu of the drawing under it", async ({
  page,
}) => {
  await still(page);
  const { drawing, map, errors } = await visit(page, "map");
  await expect(map).toBeVisible();
  const over = (await drawing.boundingBox())!;
  const { x, y, width, height } = (await map.boundingBox())!;
  const on = { x: x + width / 2, y: y + height / 2 };
  expect(on.x > over.x && on.x < over.x + over.width).toBe(true);
  expect(on.y > over.y && on.y < over.y + over.height).toBe(true);
  // The view then has a node under the middle of the map: the map puts it there
  await page.mouse.dblclick(on.x, on.y);
  await page.mouse.click(on.x, on.y, { button: "right" });
  await page.keyboard.press("Escape");
  await page.mouse.move(on.x, on.y);
  await page.mouse.down();
  await page.mouse.move(on.x - 20, on.y - 10, { steps: 4 });
  await page.mouse.up();
  // What is told is told in order: this comes after all of the above
  await drawing.click({ position: { x: over.width / 2, y: 6 } });
  await expect(events(page)).toHaveText(["background"]);
  expect(errors).toEqual([]);
});

test("what else the application lays over the drawing is there and is used", async ({
  page,
}) => {
  const { drawing } = await visit(page, "map");
  const own = page
    .getByRole("group", { name: "Mapped", exact: true })
    .getByRole("button", { name: "The page's own" });
  await expect(own).toBeVisible();
  await expect
    .poll(async () => {
      const [box, over] = [
        await own.boundingBox(),
        await drawing.boundingBox(),
      ];
      return { x: box!.x - over!.x, y: box!.y - over!.y };
    })
    .toEqual({ x: 8, y: 8 });
  await own.click();
  await expect(events(page)).toHaveText(["the page's own"]);
});

test("the map's name is the application's", async ({ page }) => {
  await visit(page, "map-words");
  await expect(
    page.getByRole("img", { name: "Alles auf einen Blick", exact: true }),
  ).toBeVisible();
});

test("the map raises no violation of the strict policy, also when it moves the view", async ({
  page,
}) => {
  await still(page);
  // Without a screenshot, which in WebKit raises a violation of its own
  const { map, errors, violations } = await visit(page, "map-beside");
  await expect(map).toBeVisible();
  await press(page, "Closer");
  await map.click({ position: { x: 30, y: 30 } });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
  await expect.poll(violations).toEqual([]);
  expect(errors).toEqual([]);
});

for (const colorScheme of ["light", "dark"] as const)
  test(`in the ${colorScheme} colour scheme axe finds no violation on the page with the map`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const { map } = await visit(page, "map");
    await expect(map).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

test("the map is there only once there is a drawing, what else lies over it before", async ({
  page,
}) => {
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  await page.route(/\/sigma-parts-[^/]*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  const { map } = await visit(page, "map");
  await expect(
    page.getByRole("button", { name: "The page's own" }),
  ).toBeVisible();
  await expect(map).toHaveCount(0);
  answer();
  await expect(map).toBeVisible();
});

test("without WebGL2 there is no map", async ({ page }) => {
  const { map } = await visit(page, "map");
  await expect(map).toBeVisible();
  await withoutWebGL2(page);
  await page.reload();
  await expect(page.getByText(/cannot draw the graph/)).toBeVisible();
  await expect(map).toHaveCount(0);
});

test("the map goes with a drawing that the browser takes away, and is back with it", async ({
  page,
}) => {
  const { drawing, map } = await open(page);
  const extension = await drawing
    .locator("canvas")
    .first()
    .evaluateHandle((canvas: HTMLCanvasElement) =>
      canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!,
    );
  await extension.evaluate((it) => it.loseContext());
  await expect(page.getByText(/^The browser has stopped/)).toBeVisible();
  await expect(map).toHaveCount(0);
  await extension.evaluate((it) => it.restoreContext());
  await expect(map).toBeVisible();
  await mapped(drawing, map, FEW);
});

test("while the nodes are on their way behind the notice there is no map", async ({
  page,
}) => {
  test.slow();
  await still(page);
  await page.addInitScript(slowClockAndFrames, true);
  const { map } = await visit(page, "map-settle");
  await expect(page.getByText(/arrang/i)).toBeVisible();
  await expect(map).toHaveCount(0);
  await release(page);
  await expect(page.getByText(/arrang/i)).toHaveCount(0, LONG);
  await expect(map).toBeVisible();
});

test("without nodes there is no map, and with the next ones there is", async ({
  page,
}) => {
  const { drawing, map } = await open(page);
  await press(page, "Empty the data");
  await expect(page.getByText("No graph to show")).toBeVisible();
  await expect(map).toHaveCount(0);
  await press(page, "Fill the data");
  await expect(map).toBeVisible();
  await mapped(drawing, map, FEW);
});

test("a picture of the drawing does not have the map", async ({ page }) => {
  await still(page);
  const { drawing, map } = await visit(page, "map");
  await expect(map).toBeVisible();
  // So that the whole frame is on the map
  await press(page, "Closer");
  await expect
    .poll(async () => (await picture(map)).find(isDark).count)
    .toBeGreaterThan(0);
  const png = await page.evaluate(async () => {
    const { graph } = window as unknown as {
      graph: { toPng(options: { scale: number }): Promise<Blob> };
    };
    const blob = await graph.toPng({ scale: 1 });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return btoa(Array.from(bytes, (one) => String.fromCharCode(one)).join(""));
  });
  const taken = search(await decode(page, png));
  const { width } = (await drawing.boundingBox())!;
  expect(taken.width).toBe(width);
  expect(taken.find(isDark).count).toBe(0);
});

for (const query of ["map", "map-narrow"])
  test(`the map covers neither the buttons nor a notice where the package puts it, on ?case=${query}`, async ({
    page,
  }) => {
    await withSoftwareWebGL2(page);
    const { drawing, map } = await visit(page, query);
    await expect(map).toBeVisible();
    const graph = page.getByRole("group", { name: "Mapped", exact: true });
    const others = {
      buttons: graph.getByRole("group", { name: "View" }),
      notice: graph.getByText(/without animation/),
    };
    await expect
      .poll(async () => {
        const box = (await map.boundingBox())!;
        const meets = async (other: Locator) => {
          const { x, y, width, height } = (await other.boundingBox())!;
          return (
            x < box.x + box.width &&
            box.x < x + width &&
            y < box.y + box.height &&
            box.y < y + height
          );
        };
        return {
          drawing: await meets(drawing),
          buttons: await meets(others.buttons),
          notice: await meets(others.notice),
        };
      })
      .toEqual({ drawing: true, buttons: false, notice: false });
  });

test("in a narrow drawing the map takes less than a third of its width, in the same shape as in a wide one", async ({
  page,
}) => {
  const sizes = async (query: string) => {
    const { drawing, map } = await visit(page, query);
    await expect(map).toBeVisible();
    const [box, over] = [
      (await map.boundingBox())!,
      (await drawing.boundingBox())!,
    ];
    return { share: box.width / over.width, shape: box.width / box.height };
  };
  const wide = await sizes("map");
  const narrow = await sizes("map-narrow");
  expect(narrow.share).toBeLessThan(1 / 3);
  expect(Math.abs(narrow.shape - wide.shape)).toBeLessThan(0.03);
});

test("an application puts the map elsewhere by a rule for its class", async ({
  page,
}) => {
  const { drawing, map } = await visit(page, "map-beside");
  await expect(map).toBeVisible();
  await expect
    .poll(async () => {
      const [box, over] = [
        await map.boundingBox(),
        await drawing.boundingBox(),
      ];
      return Math.abs(box!.x - over!.x - over!.width) <= 2;
    })
    .toBe(true);
});

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// The sides of a box in a picture that cannot be told from the ground: across the line, at a third and at two thirds of
// the side, no pixel has 3:1 to the one 7 pixels out
function untold({ at }: Picture, { left, top, right, bottom }: Box): string[] {
  const told = (line: (out: number) => Rgb) =>
    [-3, -2, -1, 0, 1, 2, 3].some((out) => contrast(line(out), line(7)) >= 3);
  const sides: Record<string, (out: number, share: number) => Rgb> = {
    left: (out, share) => at(left - out, top + share * (bottom - top)),
    right: (out, share) => at(right + out, top + share * (bottom - top)),
    top: (out, share) => at(left + share * (right - left), top - out),
    bottom: (out, share) => at(left + share * (right - left), bottom + out),
  };
  return Object.entries(sides)
    .filter(([, line]) =>
      [1 / 3, 2 / 3].some((share) => !told((out) => line(out, share))),
    )
    .map(([side]) => side);
}

for (const colorScheme of ["light", "dark"] as const)
  for (const forcedColors of ["none", "active"] as const)
    test(`the map's edge and the frame are told from the ground in the ${colorScheme} scheme with forced colours ${forcedColors}`, async ({
      page,
    }) => {
      await page.emulateMedia({
        colorScheme,
        forcedColors,
        reducedMotion: "reduce",
      });
      const { map, view, home, drawing } = await open(page);
      await press(page, "Closer");
      await press(page, "Closer");
      await expect
        .poll(async () => moved(await whole(drawing), home))
        .not.toEqual([]);
      await expect
        .poll(async () => {
          const [from, to] = await view();
          return untold(await picture(map), {
            left: from.x,
            top: from.y,
            right: to.x,
            bottom: to.y,
          });
        })
        .toEqual([]);

      // Where the package puts it, over the drawing
      await page.goto("/?case=map");
      await expect(map).toBeVisible();
      // So that the frame is away from the edge, which is then told by itself
      await press(page, "Closer");
      await press(page, "Closer");
      await settle(page);
      await expect
        .poll(async () => {
          const over = (await drawing.boundingBox())!;
          const box = (await map.boundingBox())!;
          const left = box.x - over.x;
          const top = box.y - over.y;
          return untold(await picture(drawing), {
            left,
            top,
            right: left + box.width - 1,
            bottom: top + box.height - 1,
          });
        })
        .toEqual([]);
    });

// The dots have the colours that are chosen for the drawing's surface
for (const [name, colorScheme, tokens] of [
  [
    "a dark drawing on a light page",
    "light",
    { "--skg-drawing": "#111827", "--skg-label": "#f9fafb" },
  ],
  ["the drawing of a dark page without tokens", "dark", {}],
] as const)
  test(`over ${name} the map has the drawing's surface, and its frame is told from it`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const { map, drawing } = await visit(page, "map");
    await expect(map).toBeVisible();
    await page.evaluate((tokens) => {
      for (const [name, value] of Object.entries(tokens))
        document.documentElement.style.setProperty(name, value);
    }, tokens);
    await press(page, "Closer");
    const colours = (locator: Locator) =>
      locator.evaluate((element) => {
        const { backgroundColor, borderTopColor } = getComputedStyle(element);
        const context = document.createElement("canvas").getContext("2d")!;
        // As it is painted: a browser may write it as lab()
        const painted = (colour: string) => {
          context.fillStyle = colour;
          context.fillRect(0, 0, 1, 1);
          return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        return {
          backgroundColor: painted(backgroundColor) as unknown as Rgb,
          borderTopColor: painted(borderTopColor) as unknown as Rgb,
        };
      });
    const { backgroundColor } = await colours(drawing);
    const edge = await colours(map);
    expect(edge.backgroundColor).toEqual(backgroundColor);
    const frame = await colours(map.locator(".skg-minimap-frame"));
    for (const { borderTopColor } of [edge, frame])
      expect(contrast(borderTopColor, backgroundColor)).toBeGreaterThanOrEqual(
        3,
      );
  });

// Run in the page before it opens: counts what is drawn on canvases of two dimensions, call by call, and what changes in
// the page's elements. Not the time, which on a loaded machine was up to twice as long for the same work (measured). It
// does not hear of a loop that only computes
function countWork() {
  const work = { count: 0 };
  Object.assign(window, { work });
  for (const { prototype } of [CanvasRenderingContext2D, Path2D])
    for (const [name, { value }] of Object.entries(
      Object.getOwnPropertyDescriptors(prototype),
    )) {
      if (typeof value !== "function" || name === "constructor") continue;
      const own = value as (...given: unknown[]) => unknown;
      Object.assign(prototype, {
        [name](this: unknown, ...given: unknown[]): unknown {
          work.count += 1;
          return Reflect.apply(own, this, given);
        },
      });
    }
  new MutationObserver((changes) => (work.count += changes.length)).observe(
    document,
    { attributes: true, childList: true, subtree: true },
  );
}

const MOVES = 40;

// The work of so many moves of the view: to another place, closer, or back
const workOfMoves = (page: Page) =>
  page.evaluate(async (count) => {
    const { graph, work } = window as unknown as {
      graph: { flyTo(id: string): void; zoomIn(): void; zoomOut(): void };
      work: { count: number };
    };
    const moves = [
      () => graph.flyTo("n975"),
      () => graph.flyTo("n1025"),
      () => graph.zoomOut(),
      () => graph.zoomIn(),
    ];
    // What is asked of the view is drawn with the frame after the next
    const drawn = () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      );
    await drawn();
    const before = work.count;
    for (let i = 0; i < count; i += 1) {
      moves[i % moves.length]();
      await drawn();
    }
    return work.count - before;
  }, MOVES);

test("with 2,000 nodes the map moves its frame with a zoom or a pan within the graph and draws none of the nodes again", async ({
  page,
}) => {
  await still(page);
  await page.addInitScript(countWork);
  const { map } = await visit(page, "map-many");
  await expect(map).toBeVisible();
  // Close to the middle of the graph, so that the view stays within it: beyond it the map is laid and drawn anew
  await page.evaluate(() => {
    const { graph } = window as unknown as {
      graph: { flyTo(id: string): void; zoomIn(): void };
    };
    graph.flyTo("n1025");
    for (let step = 0; step < 4; step += 1) graph.zoomIn();
  });
  await settle(page);
  const withMap = await workOfMoves(page);
  await press(page, "Map on or off");
  await expect(map).toHaveCount(0);
  const more = (withMap - (await workOfMoves(page))) / MOVES;
  // Something for the frame, and far less than one thing for each node
  expect(more).toBeGreaterThan(0);
  expect(more).toBeLessThan(100);
});
