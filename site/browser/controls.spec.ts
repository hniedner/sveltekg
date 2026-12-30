// The buttons over the drawing and the zoom, as they are drawn. The middle node of the page's grid and the one to its
// right have colours of their own; where they stand from the drawing's middle says how close the view is.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DEFAULT_MESSAGES } from "../../src/lib/messages.ts";
import {
  MOTION,
  atRest,
  drag,
  inked,
  spots,
  watch,
  type Rgb,
  type Spot,
} from "./page.ts";

const COLOURS = {
  middle: [208, 0, 0],
  right: [0, 0, 208],
} satisfies Record<string, Rgb>;

type Id = keyof typeof COLOURS;
type View = Partial<Record<Id, Spot>>;

const IDS: Id[] = ["middle", "right"];
const STEP = 1.5;

// Where the two nodes stand from the middle of the drawing
async function view(drawing: Locator): Promise<View> {
  const found = await spots(drawing, COLOURS, IDS);
  const { width, height } = (await drawing.boundingBox())!;
  return Object.fromEntries(
    Object.entries(found).map(([id, { x, y }]) => [
      id,
      { x: x - width / 2, y: y - height / 2 },
    ]),
  );
}

// The nodes that are not within 3 px of where `from` puts them, `times` as far from the middle
async function off(drawing: Locator, from: View, times = 1) {
  const now = await view(drawing);
  return IDS.filter((id) => {
    const at = now[id];
    return (
      !at ||
      Math.abs(at.x - from[id]!.x * times) > 3 ||
      Math.abs(at.y - from[id]!.y * times) > 3
    );
  });
}

const zoomed = (drawing: Locator, from: View, times: number) =>
  expect.poll(() => off(drawing, from, times)).toEqual([]);

async function open(page: Page, query = "controls") {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Controls: / });
  await expect.poll(async () => Object.keys(await view(drawing))).toEqual(IDS);
  return { drawing, errors, home: await view(drawing) };
}

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const controls = (page: Page) =>
  page.getByRole("group", { name: "Look around" });

async function press(page: Page, name: string, times = 1) {
  for (let time = 0; time < times; time += 1) await button(page, name).click();
}

test("by default three buttons in a named group lie over the drawing, read after it, each at least 24 px", async ({
  page,
}) => {
  await page.goto("/");
  const graph = page.getByRole("group", { name: "Anatomy sample" });
  const drawing = graph.getByRole("img");
  const group = graph.getByRole("group", { name: DEFAULT_MESSAGES.controls });
  const buttons = group.getByRole("button");
  await expect(buttons).toHaveCount(3);
  await expect(graph).toMatchAriaSnapshot(`
    - application:
      - img /Anatomy sample/
      - button
    - group "${DEFAULT_MESSAGES.controls}":
      - button "${DEFAULT_MESSAGES.zoomIn}"
      - button "${DEFAULT_MESSAGES.zoomOut}"
      - button "${DEFAULT_MESSAGES.fit}"
  `);
  // Those that are smaller than 24 px or not within the drawing
  await expect
    .poll(async () => {
      const over = (await drawing.boundingBox())!;
      const boxes = await Promise.all(
        (await buttons.all()).map(async (it) => (await it.boundingBox())!),
      );
      return boxes.filter(
        ({ x, y, width, height }) =>
          width < 24 ||
          height < 24 ||
          x < over.x ||
          y < over.y ||
          x + width > over.x + over.width ||
          y + height > over.y + over.height,
      );
    })
    .toEqual([]);
});

// How the buttons lie to the drawing: those smaller than 24 px, those that lie over any of it, and their tops
async function lie(page: Page, drawing: Locator) {
  const { y, height } = (await drawing.boundingBox())!;
  const all = await controls(page).getByRole("button").all();
  const boxes = await Promise.all(
    all.map(async (it) => (await it.boundingBox())!),
  );
  return {
    buttons: boxes.length,
    small: boxes.filter((box) => box.width < 24 || box.height < 24).length,
    overTheDrawing: boxes.filter((box) => box.y < y + height).length,
    lines: new Set(boxes.map((box) => Math.round(box.y))).size,
  };
}

const BELOW = { buttons: 3, small: 0, overTheDrawing: 0, lines: 1 };
const OVER = { buttons: 3, small: 0, overTheDrawing: 3, lines: 1 };

test('with controls "below" the three buttons of the named group stand in a line under the drawing, outside of it', async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "controls-below");
  await expect(controls(page)).toMatchAriaSnapshot(`
    - group "Look around":
      - button "Closer"
      - button "Further"
      - button "All of it"
  `);
  await expect.poll(() => lie(page, drawing)).toEqual(BELOW);
  // Above the text
  await expect
    .poll(async () => {
      const group = (await controls(page).boundingBox())!;
      const line = (await page.getByText(/^Graph as text/).boundingBox())!;
      return group.y + group.height <= line.y;
    })
    .toBe(true);
  expect(errors).toEqual([]);
});

test("with a value of controls that is none of theirs the buttons lie over the drawing", async ({
  page,
}) => {
  const { drawing } = await open(page, "controls-unknown");
  await expect.poll(() => lie(page, drawing)).toEqual(OVER);
});

test("a change of controls while the graph is shown moves the buttons, and keeps the drawing's height and the user's view", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, errors, home } = await open(page);
  const { height } = (await drawing.boundingBox())!;
  await drag(page, drawing, { x: 60, y: 30 }, { x: 150, y: height / 2 });
  const panned = await atRest(page, () => view(drawing));
  expect(panned.middle!.x - home.middle!.x).toBeGreaterThan(30);
  const toggle = button(page, "Buttons below or over");
  for (const wanted of [BELOW, OVER]) {
    await toggle.click();
    await expect.poll(() => lie(page, drawing)).toEqual(wanted);
    await expect
      .poll(async () => (await drawing.boundingBox())!.height)
      .toBe(height);
    await atRest(page, () => view(drawing));
    await zoomed(drawing, panned, 1);
  }
  expect(errors).toEqual([]);
});

// How many pixels of the names' canvas have ink, in a box of the drawing or in all of it
const namesInk = (
  drawing: Locator,
  box?: { x: number; y: number; width: number; height: number },
) =>
  drawing
    .locator("canvas.skg-labels")
    .evaluate((canvas: HTMLCanvasElement, box) => {
      const scale = canvas.width / canvas.clientWidth;
      const { x, y, width, height } = box ?? {
        x: 0,
        y: 0,
        width: canvas.clientWidth,
        height: canvas.clientHeight,
      };
      const { data } = canvas
        .getContext("2d")!
        .getImageData(x * scale, y * scale, width * scale, height * scale);
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
      return count;
    }, box);

async function withNames(page: Page, query: string) {
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Controls: / });
  await expect.poll(() => namesInk(drawing)).toBeGreaterThan(0);
  await atRest(page, () => namesInk(drawing));
  return drawing;
}

test('with controls "below" names are written in the corner of the drawing that the buttons over it keep free', async ({
  page,
}) => {
  const over = await withNames(page, "controls-corner");
  const group = (await controls(page).boundingBox())!;
  const origin = (await over.boundingBox())!;
  const corner = { ...group, x: group.x - origin.x, y: group.y - origin.y };
  await expect.poll(() => namesInk(over, corner)).toBe(0);
  const below = await withNames(page, "controls-corner-below");
  await expect.poll(() => namesInk(below, corner)).toBeGreaterThan(20);
});

test("each button does its step about the middle of the view, also after a pan", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, errors, home } = await open(page);
  await press(page, "Closer");
  await zoomed(drawing, home, STEP);
  await press(page, "Further");
  await zoomed(drawing, home, 1);
  await press(page, "Further");
  await zoomed(drawing, home, 1 / STEP);
  await press(page, "All of it");
  await zoomed(drawing, home, 1);

  const { height } = (await drawing.boundingBox())!;
  await drag(page, drawing, { x: 60, y: 30 }, { x: 150, y: height / 2 });
  const panned = await atRest(page, () => view(drawing));
  expect(panned.middle!.x).toBeGreaterThan(30);
  await press(page, "Closer");
  await zoomed(drawing, panned, STEP);
  await press(page, "All of it");
  await zoomed(drawing, home, 1);
  expect(errors).toEqual([]);
});

test("three quick presses are three steps: a step during a glide counts from where it goes", async ({
  page,
}) => {
  // The page's time stands still once paused, so a glide goes only as far as the test lets it
  await page.clock.install();
  const { drawing, home } = await open(page);
  await page.clock.pauseAt(Date.now() + 60_000);
  const spread = async () => (await view(drawing)).right!.x / home.right!.x;
  await press(page, "Closer");
  await page.clock.runFor(250);
  // Still on its way
  await expect.poll(spread).toBeGreaterThan(1.05);
  await expect.poll(spread).toBeLessThan(1.45);
  await press(page, "Closer");
  await page.clock.runFor(100);
  await press(page, "Closer");
  await page.clock.runFor(5000);
  await zoomed(drawing, home, STEP ** 3);
});

for (const [why, prepare, onTheNextFrames] of MOTION) {
  test(`with ${why}, a zoom ${onTheNextFrames ? "jumps" : "glides"}`, async ({
    page,
  }) => {
    await prepare(page);
    await page.clock.install();
    const { drawing, home } = await open(page);
    await page.clock.pauseAt(Date.now() + 60_000);
    await press(page, "Closer");
    // Three frames
    await page.clock.runFor(50);
    await expect
      .poll(async () => (await off(drawing, home, STEP)).length === 0)
      .toBe(onTheNextFrames);
    await page.clock.runFor(5000);
    await zoomed(drawing, home, STEP);
  });
}

// Past a limit, the way back shows where the view stopped. Twelve steps in would be 130 times closer and stop at 20;
// ten out would be 58 times further and stop at 4
for (const [limit, there, back, steps, times] of [
  ["20 times closer", "Closer", "Further", [12, 8], 20 / STEP ** 8],
  ["4 times further", "Further", "Closer", [10, 4], STEP ** 4 / 4],
] as const) {
  test(`the view goes no more than ${limit} than the whole graph`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { drawing, home } = await open(page);
    await press(page, there, steps[0]);
    await press(page, back, steps[1]);
    await expect.poll(() => off(drawing, home, times)).toEqual([]);
  });
}

for (const query of ["controls", "controls-below"])
  test(`on ?case=${query} Tab goes from the drawing to the buttons and on to the text, and Enter and Space press them, with a focus that shows`, async ({
    page,
    browserName,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { drawing, home } = await open(page, query);
    // WebKit, as Safari, takes Tab to every control only with Alt
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    // The button and the room around it, where its focus ring is
    const look = async (name: string) => {
      const { x, y, width, height } = (await button(page, name).boundingBox())!;
      const clip = {
        x: x - 4,
        y: y - 4,
        width: width + 8,
        height: height + 8,
      };
      return (await page.screenshot({ clip })).toString("base64");
    };
    const unfocused = await look("Closer");
    await button(page, "Fill the data").focus();
    // The drawing's one stop comes first
    await page.keyboard.press(tab);
    await expect(
      page.getByRole("application").getByRole("button"),
    ).toBeFocused();
    await page.keyboard.press(tab);
    await expect(button(page, "Closer")).toBeFocused();
    await expect.poll(() => look("Closer")).not.toBe(unfocused);
    await page.keyboard.press("Enter");
    await zoomed(drawing, home, STEP);
    await page.keyboard.press("Space");
    await zoomed(drawing, home, STEP ** 2);
    await page.keyboard.press(tab);
    await expect(button(page, "Further")).toBeFocused();
    await page.keyboard.press("Enter");
    await zoomed(drawing, home, STEP);
    await page.keyboard.press(tab);
    await expect(button(page, "All of it")).toBeFocused();
    await page.keyboard.press("Space");
    await zoomed(drawing, home, 1);
    await page.keyboard.press(tab);
    await expect(page.getByText(/^Graph as text/)).toBeFocused();
    await expect(page.getByRole("status", { name: "Forms sent" })).toHaveText(
      "0",
    );
  });

test("with controls false there are no buttons to zoom, and zoomIn() and zoomOut() still work", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "controls-off");
  const graph = page.getByRole("group", { name: "Controls" });
  await expect(controls(page)).toHaveCount(0);
  // Only the node's, which is no control of the view
  await expect(graph.getByRole("button")).toHaveCount(1);
  await expect(graph.getByRole("application").getByRole("button")).toHaveCount(
    1,
  );
  await press(page, "Call zoomIn()");
  await zoomed(drawing, home, STEP);
  await press(page, "Call zoomOut()");
  await zoomed(drawing, home, 1);
  expect(errors).toEqual([]);
});

test("zoomIn() while the drawing is loading is there when it has loaded", async ({
  page,
}) => {
  await page.goto("/?case=controls-early");
  const drawing = page.getByRole("img", { name: /^Controls: / });
  await expect.poll(async () => Object.keys(await view(drawing))).toEqual(IDS);
  const early = await atRest(page, () => view(drawing));
  await press(page, "All of it");
  await zoomed(drawing, early, 1 / STEP);
});

test("zoomIn() twice while the drawing is taken away is there when it comes back", async ({
  page,
}) => {
  const { drawing, home } = await open(page);
  const extension = await drawing
    .locator("canvas")
    .first()
    .evaluateHandle((canvas: HTMLCanvasElement) =>
      canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!,
    );
  await extension.evaluate((it) => it.loseContext());
  await expect(page.getByText(/^The browser has stopped/)).toBeVisible();
  await press(page, "Call zoomIn()", 2);
  await extension.evaluate((it) => it.restoreContext());
  await zoomed(drawing, home, STEP ** 2);
});

for (const query of ["controls", "controls-below"])
  test(`on ?case=${query} without data the buttons are gone and a zoom does nothing, also for the data that come later`, async ({
    page,
  }) => {
    const { drawing, errors, home } = await open(page, query);
    await expect(controls(page).getByRole("button")).toHaveCount(3);
    await press(page, "Empty the data");
    await expect(page.getByText("No graph to show")).toBeVisible();
    await expect(controls(page)).toHaveCount(0);
    await press(page, "Call zoomIn()");
    await press(page, "Fill the data");
    await expect(controls(page).getByRole("button")).toHaveCount(3);
    await expect
      .poll(async () => Object.keys(await view(drawing)))
      .toEqual(IDS);
    await atRest(page, () => view(drawing));
    await zoomed(drawing, home, 1);
    expect(errors).toEqual([]);
  });

const sample = async (page: Page) => {
  await page.goto("/");
  const graph = page.getByRole("group", { name: "Anatomy sample" });
  const group = graph.getByRole("group", { name: DEFAULT_MESSAGES.controls });
  await expect(group.getByRole("button")).toHaveCount(3);
  return { graph, buttons: group.getByRole("button") };
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`in the ${colorScheme} colour scheme axe finds no violation, the package's parts and the drawing take the scheme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const { graph, buttons } = await sample(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
    await expect
      .poll(async () => ({
        drawing: (await inked(graph.getByRole("img"))).ground,
        text: (await inked(graph.getByText(/^Graph as text/))).ground,
        buttons: await Promise.all(
          (await buttons.all()).map(async (it) => (await inked(it)).ground),
        ),
      }))
      .toEqual({
        drawing: colorScheme,
        text: colorScheme,
        buttons: [colorScheme, colorScheme, colorScheme],
      });
  });

  for (const forcedColors of ["none", "active"] as const) {
    test(`each button's icon shows in the ${colorScheme} scheme with forced colours ${forcedColors}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, forcedColors });
      const { buttons } = await sample(page);
      await expect
        .poll(async () =>
          Promise.all(
            (await buttons.all()).map(
              async (it) => (await inked(it)).standingOut > 12,
            ),
          ),
        )
        .toEqual([true, true, true]);
    });
  }
}

test("the drawing's surface is the token --skg-drawing", async ({ page }) => {
  await page.goto("/");
  const drawing = page.getByRole("img", { name: /^Anatomy sample: / });
  await expect.poll(async () => (await inked(drawing)).ground).toBe("light");
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--skg-drawing", "#000000"),
  );
  await expect.poll(async () => (await inked(drawing)).ground).toBe("dark");
});

test("under the pointer a button's icon still shows when the application sets only the text and the surface", async ({
  page,
}) => {
  const { buttons } = await sample(page);
  await page.evaluate(() => {
    const { style } = document.documentElement;
    style.setProperty("--skg-surface", "#111827");
    style.setProperty("--skg-text", "#f3f4f6");
  });
  const whole = buttons.last();
  await expect.poll(async () => (await inked(whole)).ground).toBe("dark");
  await whole.hover();
  await expect
    .poll(async () => {
      const { ground, standingOut } = await inked(whole);
      return { ground, shows: standingOut > 12 };
    })
    .toEqual({ ground: "dark", shows: true });
});
