// The force layout settling before the eyes, as it is drawn. The pages' clock gains some milliseconds at every look at
// it, so that a frame takes two steps and a settle more than a hundred frames on any machine. The specs can also hold
// the page's frames back, so that nothing moves while they look and point.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { wheel } from "./gestures.ts";
import {
  STILL,
  atRest,
  drag,
  frames,
  hold,
  release,
  settle,
  slowClockAndFrames,
  spots as spotsOf,
  watch,
  type Rgb,
  type Spot,
} from "./page.ts";
import { finger, penScrolls } from "./touch.ts";

const COLOURS = {
  n0: [208, 0, 0],
  n150: [0, 0, 208],
  n220: [0, 160, 0],
  n299: [208, 0, 208],
  added: [0, 160, 160],
} satisfies Record<string, Rgb>;

type Id = keyof typeof COLOURS;
type Spots = Partial<Record<Id, Spot>>;

const ALL: Id[] = ["n0", "n150", "n220", "n299"];
const END = { timeout: 60_000 };
// How many frames may be drawn behind the notice: those of the first drawing, and of the end
const HIDDEN = 5;

const spots = (drawing: Locator, ids: Id[] = ALL) =>
  spotsOf(drawing, COLOURS, ids);

async function visit(page: Page, query: string) {
  const { errors } = watch(page);
  await page.addInitScript(slowClockAndFrames);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Settling: / });
  return { drawing, errors };
}

const busy = (drawing: Locator) =>
  expect(drawing).toHaveAttribute("aria-busy", "true");

const settled = (drawing: Locator) =>
  expect(drawing).not.toHaveAttribute("aria-busy", "true", END);

const inView = async (drawing: Locator, ids: Id[] = ALL) =>
  Object.keys(await spots(drawing, ids));

// Settling, and far enough for its nodes to be drawn
async function settling(page: Page, query: string) {
  const { drawing, errors } = await visit(page, query);
  await busy(drawing);
  await expect.poll(() => inView(drawing), END).toEqual(ALL);
  return { drawing, errors };
}

// The notice stands in place of the graph. The page's frames are held from the start, so it does until they are released
async function behindNotice(page: Page, query = "settle-tree") {
  const { errors } = watch(page);
  await page.addInitScript(slowClockAndFrames, true);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Settling: / });
  const notice = page.getByText(/arrang/i);
  await expect(notice).toBeVisible();
  await busy(drawing);
  return { drawing, errors, notice };
}

// The nodes that are not within 3 px of where they are expected
const apart = (found: Spots, wanted: Spots) =>
  (Object.keys(wanted) as Id[]).filter(
    (id) =>
      !found[id] ||
      Math.abs(found[id].x - wanted[id]!.x) > 3 ||
      Math.abs(found[id].y - wanted[id]!.y) > 3,
  );

// Where the nodes stand at the end of a visit that the user left alone
async function undisturbed(page: Page, query = "settle-tree", ids = ALL) {
  const { drawing } = await visit(page, query);
  await busy(drawing);
  await settled(drawing);
  await expect.poll(() => inView(drawing, ids)).toEqual(ids);
  return spots(drawing, ids);
}

// A small page: Chromium draws in software here, whose time goes with the number of pixels
test.use({ viewport: { width: 640, height: 480 } });
test.beforeEach(() => test.slow());

test("while it settles the drawing is busy and the graph moves, whole in view at every look", async ({
  page,
}) => {
  const { drawing, errors } = await settling(page, "settle-tree");
  const early = await spots(drawing);
  const lost: string[][] = [];
  let looks = 0;
  await expect
    .poll(async () => {
      const seen = await inView(drawing);
      if (seen.length < ALL.length) lost.push(seen);
      looks += 1;
      return drawing.getAttribute("aria-busy");
    }, END)
    .not.toBe("true");
  expect(lost).toEqual([]);
  expect(looks).toBeGreaterThan(1);
  await expect
    .poll(async () => apart(await spots(drawing), early))
    .not.toEqual([]);
  expect(errors).toEqual([]);
});

test("a pan while it settles stays: the view is not pulled back, and fit() shows the end that an undisturbed visit shows", async ({
  page,
  context,
}) => {
  const home = await undisturbed(await context.newPage());
  const { drawing, errors } = await settling(page, "settle-tree");
  await hold(page);
  await busy(drawing);
  await drag(page, drawing, { x: 200, y: 0 });
  await release(page);
  await settled(drawing);
  await expect
    .poll(async () => apart(await spots(drawing), home))
    .not.toEqual([]);
  await page.getByRole("button", { name: "Show it whole" }).click();
  await expect.poll(async () => apart(await spots(drawing), home)).toEqual([]);
  expect(errors).toEqual([]);
});

test("fit() while it settles follows the graph again to the end", async ({
  page,
  context,
}) => {
  const home = await undisturbed(await context.newPage());
  const { drawing } = await settling(page, "settle-tree");
  await hold(page);
  await busy(drawing);
  await drag(page, drawing, { x: 200, y: 0 });
  await page
    .getByRole("button", { name: "Show it whole" })
    .dispatchEvent("click");
  await release(page);
  await settled(drawing);
  await expect.poll(async () => apart(await spots(drawing), home)).toEqual([]);
});

test("a zoom while it settles leaves the view to the user", async ({
  page,
  context,
}) => {
  const home = await undisturbed(await context.newPage());
  const { drawing, errors } = await settling(page, "settle-tree");
  await hold(page);
  await busy(drawing);
  // Without the pointer: a click waits for frames, which are held
  await page.getByRole("button", { name: "Closer" }).dispatchEvent("click");
  await release(page);
  await settled(drawing);
  await expect
    .poll(async () => apart(await spots(drawing), home))
    .not.toEqual([]);
  expect(errors).toEqual([]);
});

test("a wheel, a finger and a pen that are the page's leave the view with the graph while it settles", async ({
  page,
  context,
}) => {
  const home = await undisturbed(await context.newPage());
  const { drawing, errors } = await settling(page, "settle-shared");
  await hold(page);
  await busy(drawing);
  await wheel(page, drawing);
  const [from, to] = [
    { x: 40, y: 200 },
    { x: 40, y: 120 },
  ];
  await finger(drawing, "start", [from]);
  await finger(drawing, "move", [to]);
  await finger(drawing, "end", [], to);
  await penScrolls(drawing, from);
  await release(page);
  await settled(drawing);
  await expect.poll(async () => apart(await spots(drawing), home)).toEqual([]);
  expect(errors).toEqual([]);
});

test("two fingers of which one is beside the drawing take the view from the graph while it settles", async ({
  page,
  context,
}) => {
  const home = await undisturbed(await context.newPage());
  const { drawing, errors } = await settling(page, "settle-shared");
  await hold(page);
  await busy(drawing);
  const inside = { x: 200, y: 100 };
  // The drawing hears of no second finger before both move
  await finger(drawing, "start", [inside]);
  for (const y of [-20, 0, 20, 40])
    await finger(drawing, "move", [inside, { x: 200, y }]);
  await finger(drawing, "end", [], inside);
  await release(page);
  await settled(drawing);
  await expect
    .poll(async () => apart(await spots(drawing), home))
    .not.toEqual([]);
  expect(errors).toEqual([]);
});

test("the button for the whole graph follows it again to the end", async ({
  page,
  context,
}) => {
  const home = await undisturbed(await context.newPage());
  const { drawing } = await settling(page, "settle-tree");
  await hold(page);
  await busy(drawing);
  await page.getByRole("button", { name: "Closer" }).dispatchEvent("click");
  await page.getByRole("button", { name: "All of it" }).dispatchEvent("click");
  await release(page);
  await settled(drawing);
  await expect.poll(async () => apart(await spots(drawing), home)).toEqual([]);
});

test("a node that is dragged while the graph settles is where it was dropped at the end", async ({
  page,
}) => {
  const { drawing, errors } = await settling(page, "settle-tree");
  // Nothing moves while the node is taken and put down. It is the last of the data, so no other is drawn over it
  await hold(page);
  await busy(drawing);
  const from = (await spots(drawing, ["n299"])).n299!;
  const { width, height } = (await drawing.boundingBox())!;
  const by = {
    x: from.x < width / 2 ? 120 : -120,
    y: from.y < height / 2 ? 80 : -80,
  };
  const dropped = { n299: { x: from.x + by.x, y: from.y + by.y } };
  await drag(page, drawing, by, from);
  await release(page);
  await settled(drawing);
  await expect
    .poll(async () => apart(await spots(drawing, ["n299"]), dropped))
    .toEqual([]);
  expect(errors).toEqual([]);
});

test("data that grow while it settles end as the layout of all of them loaded at once", async ({
  page,
  context,
}) => {
  const ids: Id[] = [...ALL, "added"];
  const whole = await undisturbed(await context.newPage(), "settle-grown", ids);
  const { drawing, errors } = await settling(page, "settle-grow");
  await page.getByRole("button", { name: "Add nodes" }).click();
  await expect(drawing).toHaveAccessibleName(/^Settling: 341 nodes/);
  await busy(drawing);
  await settled(drawing);
  await expect
    .poll(async () => apart(await spots(drawing, ids), whole))
    .toEqual([]);
  expect(errors).toEqual([]);
});

for (const [why, prepare] of STILL)
  test(`with ${why} data that grow a settled graph are at their places at once, without a notice`, async ({
    page,
  }) => {
    await prepare(page);
    const { drawing, errors } = await visit(page, "settle-grow");
    await settled(drawing);
    await expect.poll(() => inView(drawing)).toEqual(ALL);
    const before = await spots(drawing);
    await hold(page);
    await page
      .getByRole("button", { name: "Add nodes" })
      .dispatchEvent("click");
    await expect(drawing).toHaveAccessibleName(/^Settling: 341 nodes/);
    // Enough to draw, too few to settle in
    await frames(page, 3);
    await expect(page.getByText(/arrang/i)).toHaveCount(0);
    const ids: Id[] = [...ALL, "added"];
    await expect.poll(() => inView(drawing, ids)).toEqual(ids);
    const early = await spots(drawing, ids);
    await release(page);
    await settled(drawing);
    await expect
      .poll(async () => apart(await spots(drawing, ids), early))
      .toEqual([]);
    // The new nodes did move earlier ones, also where none of them is drawn over
    const unhidden = Object.fromEntries(
      Object.entries(before).filter(([id]) => id !== "n220"),
    );
    await expect
      .poll(async () => apart(await spots(drawing), unhidden))
      .not.toEqual([]);
    expect(errors).toEqual([]);
  });

for (const [why, prepare] of STILL)
  test(`with ${why} a notice stands until the graph is arranged, and only the end is shown`, async ({
    page,
    context,
  }) => {
    const home = await undisturbed(await context.newPage());
    await prepare(page);
    const { drawing, errors, notice } = await behindNotice(page);
    await expect.poll(() => inView(drawing)).toEqual([]);
    await expect(notice).toBeVisible();
    await release(page);
    await expect(notice).toHaveCount(0, END);
    await expect
      .poll(async () => apart(await spots(drawing), home))
      .toEqual([]);
    expect(errors).toEqual([]);
  });

// Run in the page before it opens. Counts the frames in which anything is drawn with WebGL while the notice stands
function countHiddenFrames() {
  const counted = { frames: 0 };
  Object.assign(window, { hidden: counted });
  const request = window.requestAnimationFrame.bind(window);
  let inFrame = false;
  const count = () => {
    const notice = document.querySelector('[role="status"]')?.textContent;
    if (inFrame || !notice?.trim()) return;
    inFrame = true;
    counted.frames += 1;
    request(() => (inFrame = false));
  };
  const { prototype } = WebGL2RenderingContext;
  for (const name of [
    "drawArrays",
    "drawArraysInstanced",
    "drawElements",
    "drawElementsInstanced",
  ] as const) {
    const draw = Reflect.get(prototype, name) as (...of: unknown[]) => void;
    Object.assign(prototype, {
      [name](this: WebGL2RenderingContext, ...of: unknown[]) {
        count();
        Reflect.apply(draw, this, of);
      },
    });
  }
}

const hiddenFrames = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { hidden: { frames: number } }).hidden.frames,
  );

for (const [why, prepare] of STILL)
  test(`with ${why} the frames of a layout behind the notice are not drawn, only its start and its end`, async ({
    page,
  }) => {
    await prepare(page);
    await page.addInitScript(countHiddenFrames);
    const { drawing, notice } = await behindNotice(page);
    await release(page);
    await expect(notice).toHaveCount(0, END);
    await expect.poll(() => inView(drawing)).toEqual(ALL);
    // A settle takes more than a hundred frames
    await expect.poll(() => hiddenFrames(page)).toBeLessThanOrEqual(HIDDEN);
  });

for (const [why, prepare] of STILL) {
  test(`with ${why} flyTo() behind the notice ends with the node in the middle`, async ({
    page,
  }) => {
    await prepare(page);
    const { drawing, notice } = await behindNotice(page);
    await page
      .getByRole("button", { name: "Fly to n220" })
      .dispatchEvent("click");
    await release(page);
    await expect(notice).toHaveCount(0, END);
    const { width, height } = (await drawing.boundingBox())!;
    const middle = { n220: { x: width / 2, y: height / 2 } };
    await expect
      .poll(async () => apart(await spots(drawing, ["n220"]), middle))
      .toEqual([]);
  });

  test(`with ${why} fit() behind the notice, after a zoom, ends with the whole graph`, async ({
    page,
    context,
  }) => {
    const home = await undisturbed(await context.newPage());
    await prepare(page);
    const { drawing, notice } = await behindNotice(page);
    await page.getByRole("button", { name: "Closer" }).dispatchEvent("click");
    await page
      .getByRole("button", { name: "Show it whole" })
      .dispatchEvent("click");
    await release(page);
    await expect(notice).toHaveCount(0, END);
    await expect
      .poll(async () => apart(await spots(drawing), home))
      .toEqual([]);
  });

  test(`with ${why} a zoom behind the notice counts from the whole graph at its end`, async ({
    page,
  }) => {
    await prepare(page);
    const { drawing, notice } = await behindNotice(page);
    await page.getByRole("button", { name: "Zoom out" }).dispatchEvent("click");
    await frames(page, 20);
    await expect(notice).toBeVisible();
    await page.getByRole("button", { name: "Zoom out" }).dispatchEvent("click");
    await release(page);
    await expect(notice).toHaveCount(0, END);
    await expect.poll(() => inView(drawing)).toEqual(ALL);
    const further = await atRest(page, () => spots(drawing));
    await page.getByRole("button", { name: "Show it whole" }).click();
    const wide = (at: Spots) =>
      Math.hypot(at.n0!.x - at.n299!.x, at.n0!.y - at.n299!.y);
    // Two steps of a half more; one is 1.5. Some dozen pixels apart, each found to half a pixel
    const times = async () => wide(await spots(drawing)) / wide(further);
    await expect.poll(times).toBeGreaterThan(2);
    expect(await times()).toBeLessThan(2.5);
  });

  // More than a thousand nodes settle behind the notice also when they grow, and then the view stays
  test(`with ${why} a node that is held when the notice comes is where it was dropped when it goes`, async ({
    page,
  }) => {
    await prepare(page);
    const { drawing, errors, notice } = await behindNotice(page, "settle-many");
    await release(page);
    await expect(notice).toHaveCount(0, END);
    await expect.poll(() => inView(drawing, ["n299"])).toEqual(["n299"]);
    await hold(page);
    const from = (await spots(drawing, ["n299"])).n299!;
    const { x, y, width, height } = (await drawing.boundingBox())!;
    const to = {
      x: from.x + (from.x < width / 2 ? 120 : -120),
      y: from.y + (from.y < height / 2 ? 80 : -80),
    };
    await page.mouse.move(x + from.x, y + from.y);
    await page.mouse.down();
    // The drawing library starts a drag where the first movement ends
    await page.mouse.move(x + from.x + 1, y + from.y + 1);
    await page
      .getByRole("button", { name: "Add nodes" })
      .dispatchEvent("click");
    await expect(notice).toBeVisible();
    // The notice has moved the drawing down, under the pointer
    const now = (await drawing.boundingBox())!;
    await page.mouse.move(now.x + to.x, now.y + to.y, { steps: 5 });
    await page.mouse.up();
    await release(page);
    await expect(notice).toHaveCount(0, END);
    await expect
      .poll(async () => apart(await spots(drawing, ["n299"]), { n299: to }))
      .toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("a style that changes with every frame does not hold the graph up", async ({
  page,
}) => {
  const { drawing, errors } = await settling(page, "settle-pulse");
  await settled(drawing);
  expect(errors).toEqual([]);
});

test("a drawing that is taken away while it settles is not busy, and settles when it is back", async ({
  page,
  context,
}) => {
  const home = await undisturbed(await context.newPage());
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing } = await visit(page, "settle-tree");
  await busy(drawing);
  const extension = await drawing
    .locator("canvas")
    .first()
    .evaluateHandle((canvas: HTMLCanvasElement) =>
      canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!,
    );
  await extension.evaluate((it) => it.loseContext());
  await expect(page.getByText(/^The browser has stopped/)).toBeVisible();
  await expect(drawing).not.toHaveAttribute("aria-busy", "true");
  await expect(page.getByText(/arrang/i)).toHaveCount(0);
  await extension.evaluate((it) => it.restoreContext());
  await busy(drawing);
  await settled(drawing);
  await expect.poll(async () => apart(await spots(drawing), home)).toEqual([]);
});

// How far the button's middle is from the node's, to the nearest 3 px; both are measured while the frames are held
async function buttonOff(page: Page, drawing: Locator) {
  const button = page.getByRole("application").getByRole("button");
  const over = (await drawing.boundingBox())!;
  const box = (await button.boundingBox())!;
  const at = (await spots(drawing, ["n220"])).n220!;
  return {
    x: Math.abs(box.x + box.width / 2 - over.x - at.x) > 3,
    y: Math.abs(box.y + box.height / 2 - over.y - at.y) > 3,
  };
}

test("the button of the current node goes with it while the graph settles, and at the end", async ({
  page,
}) => {
  const { drawing, errors } = await settling(page, "settle-keys");
  const button = page.getByRole("application").getByRole("button");
  const on = { x: false, y: false };
  await hold(page);
  await busy(drawing);
  // Arrives at the selected node
  await button.focus();
  await expect.poll(() => buttonOff(page, drawing)).toEqual(on);
  const first = await spots(drawing, ["n220"]);
  // Not a look at frames that run: one of those alone took over 5 s on a loaded machine
  await frames(page, 20);
  expect(apart(await spots(drawing, ["n220"]), first)).not.toEqual([]);
  await expect.poll(() => buttonOff(page, drawing)).toEqual(on);
  await release(page);
  await settled(drawing);
  await expect.poll(() => buttonOff(page, drawing)).toEqual(on);
  await expect(button).toBeFocused();
  expect(errors).toEqual([]);
});

for (const [why, prepare] of STILL)
  test(`with ${why} the button of the current node does not go through the settling either, and is on its node at the end`, async ({
    page,
  }) => {
    await prepare(page);
    const { drawing } = await behindNotice(page, "settle-keys");
    const button = page.getByRole("application").getByRole("button");
    await button.focus();
    await button.evaluate((it: HTMLElement) => {
      const places = new Set<string>();
      Object.assign(window, { places });
      new MutationObserver(() =>
        places.add(`${it.style.left} ${it.style.top}`),
      ).observe(it, { attributeFilter: ["style"] });
    });
    await release(page);
    await settled(drawing);
    await settle(page);
    // At most where it stood, and the end: the last frame draws the nodes, then the view
    expect(
      await page.evaluate(
        () => (window as unknown as { places: Set<string> }).places.size,
      ),
    ).toBeLessThanOrEqual(2);
    await expect
      .poll(() => buttonOff(page, drawing))
      .toEqual({ x: false, y: false });
  });
