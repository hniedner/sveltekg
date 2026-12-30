// Colours for a light and for a dark ground (src/Scheme.svelte, ?case=scheme-pairs): which of the two the drawing, the
// legend and a picture have, and what they do when the ground changes.
import { expect, test, type Page } from "@playwright/test";
import {
  atRest,
  decode,
  like,
  pixels,
  search,
  settle,
  unlike,
  watch,
  type Rgb,
} from "./page.ts";
import { SWITCHES } from "./schemes.ts";

// By the page's order of types: of the nodes, then of the first type of edges, whose head has the line's colour
const LIGHT = ["#0f766e", "#9a3412", "#166534", "#7e22ce", "#9d174d"];
const DARK = ["#93c5fd", "#fdba74", "#86efac", "#d8b4fe", "#f9a8d4"];
// Each far from the colour that a node has without a style
const ORGANS: Record<"light" | "dark", Rgb> = {
  light: [15, 118, 110],
  dark: [147, 197, 253],
};

const drawingOf = (page: Page) => page.getByRole("img", { name: /^Scheme: / });
const legendOf = (page: Page) => page.getByRole("group", { name: "Legend" });
const full = (page: Page) => pixels(drawingOf(page));

async function open(
  page: Page,
  query = "",
  system: "light" | "dark" = "light",
) {
  const watched = watch(page);
  await page.emulateMedia({ colorScheme: system, reducedMotion: "reduce" });
  await page.goto(`/?case=scheme-pairs${query}`);
  await expect(drawingOf(page)).toHaveAttribute("aria-busy", "false");
  await expect(legendOf(page)).toBeVisible();
  // Read before the first screenshot, which in WebKit raises a violation of its own
  await expect.poll(watched.violations).toEqual([]);
  await atRest(page, async () => (await full(page)).data.toString("base64"));
  return watched;
}

// What fills the nodes' samples of the legend, by their marks: they have no role, being hidden from assistive technology
const samples = (page: Page) =>
  legendOf(page)
    .locator(".skg-legend-part")
    .first()
    .locator("svg path")
    .evaluateAll((paths) => paths.map((path) => path.getAttribute("fill")));
const lineOf = (page: Page) =>
  legendOf(page).locator("path[stroke]").first().getAttribute("stroke");

const has = async (page: Page, colour: Rgb) => {
  const shown = search(await full(page));
  return shown.find(like(colour)).count > 40;
};

for (const [name, change] of SWITCHES)
  test(`when ${name} changes, drawing and legend have the other colour of each pair, there and back`, async ({
    page,
  }) => {
    await open(page, "", "dark");
    await expect.poll(() => samples(page)).toEqual(DARK);
    const dark = await full(page);
    const { errors } = await open(page);
    await expect.poll(() => samples(page)).toEqual(LIGHT);
    const light = await full(page);
    for (const [to, wanted, colours, line] of [
      ["dark", dark, DARK, "#e5e7eb"],
      ["light", light, LIGHT, "#374151"],
    ] as const) {
      await change(page, to);
      await expect.poll(() => samples(page)).toEqual(colours);
      await expect.poll(() => lineOf(page)).toBe(line);
      await expect
        .poll(async () => unlike(await full(page), wanted))
        .toBeLessThan(0.001);
    }
    expect(errors).toEqual([]);
  });

const setToken = (page: Page, name: string, value: string) =>
  page.evaluate(
    ([name, value]) => {
      document.documentElement.style.setProperty(name, value);
    },
    [name, value],
  );

test("a dark drawing on a light page, by its token alone from a script, has the dark colours, in the legend too", async ({
  page,
}) => {
  await open(page);
  await expect.poll(() => has(page, ORGANS.light)).toBe(true);
  await setToken(page, "--skg-drawing", "#181818");
  await expect.poll(() => samples(page)).toEqual(DARK);
  await expect.poll(() => has(page, ORGANS.dark)).toBe(true);
  await setToken(page, "--skg-drawing", "#ffffff");
  await expect.poll(() => samples(page)).toEqual(LIGHT);
  await expect.poll(() => has(page, ORGANS.light)).toBe(true);
});

test("a white drawing on a dark page has the light colours", async ({
  page,
}) => {
  await open(page, "&drawing=%23ffffff", "dark");
  await expect.poll(() => samples(page)).toEqual(LIGHT);
  await expect.poll(() => has(page, ORGANS.light)).toBe(true);
});

test("a drawing that lets the page through goes by the colour of its names, also when that changes", async ({
  page,
}) => {
  await open(page, "&drawing=transparent&label=%23ffffff");
  await expect.poll(() => samples(page)).toEqual(DARK);
  await expect.poll(() => has(page, ORGANS.dark)).toBe(true);
  await setToken(page, "--skg-label", "#1f2937");
  await expect.poll(() => samples(page)).toEqual(LIGHT);
  await expect.poll(() => has(page, ORGANS.light)).toBe(true);
});

for (const [name, property, away, top] of [
  ["not displayed", "display", "none", 0],
  ["skipped, as in closed details,", "content-visibility", "hidden", 0],
  ["not displayed, far down in the page,", "display", "none", 3000],
] as const)
  test(`a legend that is ${name} while the scheme changes has the right colours once it is there again`, async ({
    page,
  }) => {
    await open(page);
    await page.evaluate((top) => {
      document.body.style.setProperty("padding", `${top}px 0`);
      window.scrollTo(0, top);
    }, top);
    const put = (value: string) =>
      page.locator("main").evaluate(
        (main, [property, value]) => {
          main.style.setProperty(property, value);
        },
        [property, value],
      );
    await expect.poll(() => samples(page)).toEqual(LIGHT);
    // By its element: what is away has no role
    await put(away);
    await SWITCHES[0][1](page, "dark");
    await settle(page);
    await put("");
    await expect(legendOf(page)).toBeInViewport();
    await expect.poll(() => samples(page)).toEqual(DARK);
  });

// The pane has no position of its own, so that what is positioned in it is not cut off by it
test("what the legend knows the ground by lengthens no page, far down in a pane that scrolls", async ({
  page,
}) => {
  await open(page);
  const [withIt, without] = await legendOf(page).evaluate((legend) => {
    const pane = legend.parentElement!;
    pane.style.setProperty("position", "static");
    pane.style.setProperty("overflow", "auto");
    pane.style.setProperty("height", "200px");
    legend.style.setProperty("margin", "5000px 0 0 5000px");
    const root = document.documentElement;
    const size = () => [root.scrollWidth, root.scrollHeight];
    const before = size();
    legend.querySelector<SVGElement | HTMLElement>(".skg-ground")!.remove();
    return [before, size()];
  });
  expect(withIt).toEqual(without);
});

test("a picture that is asked for in the same step as the change has the colours of the new ground", async ({
  page,
}) => {
  await open(page);
  const base64 = await page.evaluate(async () => {
    const { graph } = window as unknown as {
      graph: { toPng(options?: object): Promise<Blob> };
    };
    document.documentElement.style.setProperty("color-scheme", "dark");
    const bytes = new Uint8Array(await (await graph.toPng()).arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  });
  const shown = search(await decode(page, base64));
  expect(shown.find(like(ORGANS.dark)).count).toBeGreaterThan(40);
  expect(shown.find(like(ORGANS.light)).count).toBe(0);
});
