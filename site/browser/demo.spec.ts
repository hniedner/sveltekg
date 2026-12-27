// The demo page as it is published: its own files alone, in both colour schemes, on a desktop and on a phone.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { settle, watch } from "./page.ts";

const WIDE = { width: 1200, height: 1000 };
const PHONE = { width: 390, height: 844 };

const sourceOf = (file: string) =>
  readFileSync(join(import.meta.dirname, "..", "demo", file), "utf8");

async function open(page: Page) {
  const watched = watch(page);
  await page.goto("/demo/index.html");
  const graph = page.getByRole("group", { name: "The human body" });
  const drawing = graph.getByRole("img", { name: /^The human body: 184 / });
  // The first picture alone can take five seconds on a loaded machine
  await expect(drawing).toHaveAttribute("aria-busy", "false", {
    timeout: 15_000,
  });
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
    test(`on ${name}, ${colorScheme}: axe and the policy find nothing, no error is told, and nothing is wider than the page`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const { errors, violations } = await open(page);
      const { violations: found } = await new AxeBuilder({ page }).analyze();
      expect(found).toEqual([]);
      expect(await violations()).toEqual([]);
      expect(errors).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBeLessThanOrEqual(0);
    });

test("on a phone the drawing begins in the upper half of the screen", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const { drawing } = await open(page);
  expect((await drawing.boundingBox())!.y).toBeLessThan(PHONE.height / 2);
});

test("by keyboard alone: a search leads to a node and what it is joined to, and back to all, the focus staying where it is", async ({
  page,
}) => {
  const { field, again } = await open(page);
  await expect(again).toHaveAttribute("aria-disabled", "true");
  await field.focus();
  await page.keyboard.type("spinal cord");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("Spinal cord");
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

test("its links and its install line are those of the package's manifest", async ({
  page,
}) => {
  await open(page);
  const { name, version, repository } = JSON.parse(
    readFileSync(join(import.meta.dirname, "..", "..", "package.json"), "utf8"),
  ) as { name: string; version: string; repository: { url: string } };
  const address = repository.url.replace(/^git\+|\.git$/g, "");
  await expect(
    page.getByRole("link", { name: "SvelteKG on GitHub" }),
  ).toHaveAttribute("href", address);
  await expect(page.getByRole("link", { name: "Guide" })).toHaveAttribute(
    "href",
    `${address}/blob/main/docs/guide.md`,
  );
  await expect(
    page.getByText(`npm install ${name}@${version}`, { exact: true }),
  ).toBeVisible();
});
