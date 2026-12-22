// The buttons over the drawing and the zoom, as they are drawn. The middle node of the page's grid and the one to its
// right have colours of their own; where they stand from the drawing's middle says how close the view is.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DEFAULT_MESSAGES } from "../../src/lib/messages.ts";
import {
  atRest,
  drag,
  picture,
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
    - img /Anatomy sample/
    - group "${DEFAULT_MESSAGES.controls}":
      - button "${DEFAULT_MESSAGES.zoomIn}"
      - button "${DEFAULT_MESSAGES.zoomOut}"
      - button "${DEFAULT_MESSAGES.showWhole}"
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

for (const [motion, onTheNextFrames] of [
  ["reduce", true],
  ["no-preference", false],
] as const) {
  test(`with prefers-reduced-motion ${motion}, a zoom ${onTheNextFrames ? "jumps" : "glides"}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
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

test("the keyboard reaches the buttons with Tab and presses them with Enter and Space, with a focus that shows", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, home } = await open(page);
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
  await expect(page.getByRole("status", { name: "Forms sent" })).toHaveText(
    "0",
  );
});

test("with controls false there are no buttons, and zoomIn() and zoomOut() still work", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "controls-off");
  const graph = page.getByRole("group", { name: "Controls" });
  await expect(controls(page)).toHaveCount(0);
  await expect(graph.getByRole("button")).toHaveCount(0);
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

test("without data the buttons are gone and a zoom does nothing, also for the data that come later", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page);
  await expect(controls(page).getByRole("button")).toHaveCount(3);
  await press(page, "Empty the data");
  await expect(page.getByText("No graph to show")).toBeVisible();
  await expect(controls(page)).toHaveCount(0);
  await press(page, "Call zoomIn()");
  await press(page, "Fill the data");
  await expect(controls(page).getByRole("button")).toHaveCount(3);
  await expect.poll(async () => Object.keys(await view(drawing))).toEqual(IDS);
  await atRest(page, () => view(drawing));
  await zoomed(drawing, home, 1);
  expect(errors).toEqual([]);
});

// Of an element's picture: whether most of it is light or dark, and how many pixels stand out against that with the
// contrast WCAG asks of what is not text (3:1)
async function inked(element: Locator) {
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
  const light = (colour: Rgb) => {
    const [r, g, b] = colour.map((value) =>
      value / 255 <= 0.04045
        ? value / 255 / 12.92
        : ((value / 255 + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  };
  const under = light(ground.split(",").map(Number) as unknown as Rgb);
  return {
    ground: under > 0.4 ? "light" : "dark",
    standingOut: all.filter(
      (colour) =>
        Math.max(light(colour), under) / Math.min(light(colour), under) >= 3,
    ).length,
  };
}

const sample = async (page: Page) => {
  await page.goto("/");
  const graph = page.getByRole("group", { name: "Anatomy sample" });
  const group = graph.getByRole("group", { name: DEFAULT_MESSAGES.controls });
  await expect(group.getByRole("button")).toHaveCount(3);
  return { graph, buttons: group.getByRole("button") };
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`in the ${colorScheme} colour scheme axe finds no violation, the package's parts take the scheme and the drawing stays light`, async ({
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
        drawing: "light",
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
