// The demo page as it is published: its own files alone, in both colour schemes, on a desktop and on a phone.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { codeOf } from "../../test/doc-blocks.ts";
import { settle, watch } from "./page.ts";

const WIDE = { width: 1200, height: 1000 };
const PHONE = { width: 390, height: 844 };

const sourceOf = (file: string) =>
  readFileSync(join(import.meta.dirname, "..", "demo", file), "utf8");

const manifest = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "..", "package.json"), "utf8"),
) as {
  name: string;
  homepage: string;
  repository: { url: string };
};
const REPOSITORY = manifest.repository.url.replace(/^git\+|\.git$/g, "");

async function open(page: Page) {
  const watched = watch(page);
  await page.goto("/demo/index.html");
  const graph = page.getByRole("group", { name: "The human body" });
  const drawing = graph.getByRole("img", { name: /^The human body: 184 / });
  // The first picture alone can take five seconds on a loaded machine
  await expect(drawing).toHaveAttribute("aria-busy", "false", {
    timeout: 15_000,
  });
  // The second example's drawing too
  await expect(page.getByRole("img", { name: /^Bicycle: / })).toHaveAttribute(
    "aria-busy",
    "false",
    { timeout: 15_000 },
  );
  return {
    ...watched,
    drawing,
    field: page.getByRole("combobox", { name: "Find a node" }),
    again: page.getByRole("button", { name: "Show all", exact: true }),
  };
}

for (const [name, viewport] of [
  ["a desktop", WIDE],
  ["a phone", PHONE],
] as const)
  for (const colorScheme of ["light", "dark"] as const)
    test(`on ${name}, ${colorScheme}: axe and the policy find nothing, no error is told, no other host is asked, and nothing is wider than the page`, async ({
      page,
      baseURL,
    }) => {
      const asked: string[] = [];
      page.on("request", (request) => asked.push(new URL(request.url()).host));
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const { errors, violations } = await open(page);
      const { violations: found } = await new AxeBuilder({ page }).analyze();
      expect(found).toEqual([]);
      expect(await violations()).toEqual([]);
      expect(errors).toEqual([]);
      expect([...new Set(asked)]).toEqual([new URL(baseURL!).host]);
      expect(await tooWide(page)).toBeLessThanOrEqual(0);
    });

const tooWide = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("at 320 px nothing is wider than the page, with the text of all graphs open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page);
  for (const summary of await page.getByText(/^Graph as text: /).all())
    await summary.click();
  expect(await tooWide(page)).toBeLessThanOrEqual(0);
});

test("on a desktop the first screen has the name, the two ways on and the beginning of the demo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { drawing } = await open(page);
  const banner = page.getByRole("banner");
  await expect(
    banner.getByRole("link", { name: "Get started" }),
  ).toBeInViewport();
  await expect(banner.getByRole("link", { name: "GitHub" })).toHaveAttribute(
    "href",
    REPOSITORY,
  );
  expect((await drawing.boundingBox())!.y).toBeLessThan(600);
});

test("the page has its landmarks, and its headings in the order of its parts", async ({
  page,
}) => {
  await open(page);
  await expect(page.getByRole("banner")).toHaveCount(1);
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("contentinfo")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("SvelteKG");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Live demo",
    "Why SvelteKG",
    "Get started",
    "A graph beside a table",
    "Lines that go the way you choose",
    "When to take something else",
    "Before you start",
    "The code of the big example",
  ]);
});

test("'Get started' leads to the install line and to the README's shortest example, word for word", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("link", { name: "Get started" }).press("Enter");
  const part = page.getByRole("region", { name: "Get started" });
  await expect(
    part.getByRole("heading", { name: "Get started" }),
  ).toBeInViewport();
  await expect(
    part.getByText(`npm install ${manifest.name}`, {
      exact: true,
    }),
  ).toBeVisible();
  await expect
    .poll(() => part.locator("pre.code").evaluate((pre) => pre.textContent))
    .toBe(codeOf("README.md / Start / svelte 1"));
});

// What is selected in the big graph, by its text, which is there once it is open
async function selectedIn(page: Page) {
  const demo = page.getByRole("region", { name: "Live demo" });
  await demo.getByText(/^Graph as text: /).press("Enter");
  return demo.locator(".skg-text [aria-pressed=true]");
}

test("the small graph and the table beside it share what is selected", async ({
  page,
}) => {
  await open(page);
  const part = page.getByRole("region", { name: "A graph beside a table" });
  const wheel = part.getByRole("checkbox", { name: "Front wheel" });
  const text = part.getByText(/^Graph as text: /);
  await text.click();
  // The node's own button in the text, which says whether the node is selected
  const button = (pressed: boolean) =>
    part.getByRole("button", { name: "Front wheel, part", pressed });
  const node = button(false);
  const chosen = button(true);
  await expect(node).toHaveCount(1);
  await wheel.press("Space");
  await expect(chosen).toHaveCount(1);
  // And from the graph back to the table
  await chosen.press("Enter");
  await expect(wheel).not.toBeChecked();
});

test("every link, button and field is reached by Tab, and shows where the focus is", async ({
  page,
  browserName,
}) => {
  // Safari's engine goes to links with Alt held, as Safari does unless it is set otherwise
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await open(page);
  // All that a press can be for, but the tabs that the arrow keys go to; the drawing's own are the package's
  const names = await page.evaluate(() => {
    const all = [
      ...document.querySelectorAll<HTMLElement>(
        "a[href], button, input, select, summary",
      ),
    ].filter(
      (one) =>
        !one.closest(".skg") &&
        !one.matches("[role=tab][aria-selected=false]") &&
        one.checkVisibility(),
    );
    Object.assign(window, { all });
    return all.map((one) => one.textContent.trim() || one.outerHTML);
  });
  expect(names.length).toBeGreaterThan(30);
  const unseen: string[] = [];
  const reached = new Set<number>();
  for (let press = 0; press < 120; press += 1) {
    await page.keyboard.press(tab);
    const at = await page.evaluate(() => {
      const element = document.activeElement!;
      const { outlineStyle, outlineWidth, boxShadow } =
        getComputedStyle(element);
      const { all } = window as unknown as { all: Element[] };
      return {
        index: all.indexOf(element),
        said:
          element.getAttribute("aria-label") ??
          element.textContent?.trim().slice(0, 40) ??
          "",
        // The drawing's own ring is the package's, and is tested there
        own: !element.closest(".skg"),
        seen:
          (outlineStyle !== "none" && parseFloat(outlineWidth) > 0) ||
          boxShadow !== "none",
      };
    });
    reached.add(at.index);
    if (at.own && !at.seen) unseen.push(at.said);
    if (at.said === "Licence") break;
  }
  expect(unseen).toEqual([]);
  expect(names.filter((_, index) => !reached.has(index))).toEqual([]);
});

test("on a phone the drawing begins in the upper half of the screen", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const { drawing } = await open(page);
  expect((await drawing.boundingBox())!.y).toBeLessThan(PHONE.height / 2);
});

test("by keyboard alone: a search selects a node and sets back what it is not joined to, and a button ends that, the focus staying where it is", async ({
  page,
}) => {
  const { field, again } = await open(page);
  await expect(again).toHaveAttribute("aria-disabled", "true");
  await field.focus();
  await page.keyboard.type("spinal cord");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("Spinal cord");
  await expect(await selectedIn(page)).toHaveText([/^Spinal cord/]);
  await expect(again).toHaveAttribute("aria-disabled", "false");
  await again.focus();
  await page.keyboard.press("Enter");
  await expect(again).toHaveAttribute("aria-disabled", "true");
  await expect(again).toBeFocused();
});

test("a search finds a line too, and leads to its two ends", async ({
  page,
}) => {
  const { field, again } = await open(page);
  await field.fill("part of brain");
  const line = page
    .getByRole("group", { name: "Edges" })
    .getByRole("option")
    .first();
  const said = (await line.textContent())!.trim();
  await line.click();
  expect(said).toMatch(/part of\W+Brain$/);
  await expect(again).toHaveAttribute("aria-disabled", "false");
  const from = said.replace(/\W+part of\W+Brain$/, "");
  const marked = await selectedIn(page);
  await expect(marked).toHaveCount(2);
  await expect(marked.filter({ hasText: from })).not.toHaveCount(0);
  await expect(marked.filter({ hasText: /^Brain/ })).not.toHaveCount(0);
});

test("the legend lists the types that the graph has, and no other", async ({
  page,
}) => {
  await open(page);
  const entry = (name: string) => page.getByRole("button", { name });
  await expect(entry("muscle")).toBeVisible();
  await page.getByRole("button", { name: "Try 2,000 made-up nodes" }).click();
  await expect(entry("nerve")).toBeVisible();
  await expect(entry("part of")).toBeVisible();
  await expect(entry("muscle")).toHaveCount(0);
  await expect(entry("supplies")).toHaveCount(0);
});

test("'Show all' looks otherwise while there is nothing to go back from", async ({
  page,
}) => {
  const { field, again } = await open(page);
  await expect(again).toHaveCSS("border-top-style", "dashed");
  await field.fill("spinal cord");
  await field.press("Enter");
  await expect(again).toHaveCSS("border-top-style", "solid");
});

test("the code is the page's own, in tabs that go by the arrow keys, each with its colours", async ({
  page,
}) => {
  await open(page);
  const tab = (name: string) => page.getByRole("tab", { name });
  await tab("Component").focus();
  for (const [name, file, key] of [
    ["Component", "Explorer.svelte", "ArrowRight"],
    ["Look", "look.ts", "ArrowRight"],
    ["Data", "body.ts", "ArrowRight"],
    ["Component", "Explorer.svelte", "End"],
    ["Data", "body.ts", "Home"],
  ] as const) {
    await expect(tab(name)).toBeFocused();
    await expect(tab(name)).toHaveAttribute("aria-selected", "true");
    const code = page.getByRole("tabpanel").locator("pre");
    await expect(code).toHaveCount(1);
    // As it is, with its line breaks, which `toHaveText` would pass over
    await expect
      .poll(() => code.evaluate((element) => element.textContent))
      .toBe(sourceOf(file));
    const colours = await code
      .locator("span")
      .evaluateAll(
        (all) => new Set(all.map((e) => getComputedStyle(e).color)).size,
      );
    expect(colours).toBeGreaterThan(3);
    await page.keyboard.press(key);
  }
});

test("the choice of colours holds against the system's, and after the page is loaded again", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page);
  const ground = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await ground();
  await page.getByLabel("Colours").selectOption("dark");
  await expect.poll(ground).not.toBe(light);
  const dark = await ground();
  await page.reload();
  await expect.poll(ground).toBe(dark);
  await expect(page.getByLabel("Colours")).toHaveValue("dark");
});

test("2,000 made-up nodes are drawn at a press, and the body again at the next", async ({
  page,
}) => {
  const { errors, drawing } = await open(page);
  await page.getByRole("button", { name: "Try 2,000 made-up nodes" }).click();
  await expect(
    page.getByRole("img", { name: /^Made-up graph: 2000 nodes/ }),
  ).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
  await page.getByRole("button", { name: "Back to the human body" }).click();
  await expect(drawing).toBeVisible();
  await settle(page);
  expect(errors).toEqual([]);
});

test("its links, and what a shared link shows, are those of the package's manifest", async ({
  page,
}) => {
  await open(page);
  const footer = page.getByRole("contentinfo");
  for (const [name, path] of [
    ["SvelteKG on GitHub", ""],
    ["Guide", "/blob/main/docs/guide.md"],
    ["API reference", "/blob/main/docs/api/README.md"],
    ["Changelog", "/blob/main/CHANGELOG.md"],
    ["Contributing", "/blob/main/CONTRIBUTING.md"],
    ["Security", "/blob/main/SECURITY.md"],
    ["Licence", "/blob/main/LICENSE"],
  ])
    await expect(
      footer.getByRole("link", { name, exact: true }),
    ).toHaveAttribute("href", `${REPOSITORY}${path}`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    manifest.homepage,
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    manifest.homepage,
  );
  const said = await page
    .locator('meta[name="description"]')
    .getAttribute("content");
  await expect(page.getByRole("banner")).toContainText(said!);
});
