// A page that a server has rendered: before its script is there, without one, and when the browser takes it over. What
// the server's markup says is src/lib/server-render.test.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { watch } from "./page.ts";
import { rendered, serve } from "./served.ts";

const URL = "/?case=served";
let markup: string;
test.beforeAll(async () => {
  markup = await rendered("served");
});

function parts(page: Page) {
  const graph = page.getByRole("group", { name: "Served", exact: true });
  return {
    graph,
    summary: graph.getByText(/^Graph as text/),
    drawing: graph.getByRole("img", { name: /^Served: /, includeHidden: true }),
    entries: graph.locator("details > ul > li"),
    after: page.getByText("After the graph"),
  };
}

// The page's script is held back until `go`
async function held(page: Page) {
  await serve(page, markup);
  let go = () => {};
  const gone = new Promise<void>((done) => (go = done));
  await page.route(/\/assets\/.*\.js$/, async (route) => {
    await gone;
    await route.continue();
  });
  await page.goto(URL, { waitUntil: "commit" });
  await expect(parts(page).after).toBeVisible();
  return go;
}

const drawn = (page: Page) =>
  // The first drawing of a browser without a graphics card takes seconds
  expect(parts(page).drawing).toHaveAttribute("aria-busy", "false", {
    timeout: 20_000,
  });

test.describe("without a script", () => {
  test.use({ javaScriptEnabled: false });

  test("the graph is there to read, and nothing that does nothing", async ({
    page,
  }) => {
    await serve(page, markup);
    await page.goto(URL);
    const { graph, summary, drawing, entries } = parts(page);
    await expect(summary).toHaveText("Graph as text: 3 nodes, 2 edges");
    await expect(drawing).toBeHidden();
    await expect(graph.getByRole("button")).toHaveCount(0);
    await expect(entries.first()).toBeHidden();
    await summary.click();
    await expect(entries).toHaveText([
      /^\s*Heart, organ\s*part of, from: Chest; Lung\s*$/,
      /^\s*Chest, region\s*part of: Heart\s*$/,
      /^\s*Lung, organ\s*part of: Heart\s*$/,
    ]);
    await expect(entries.first()).toBeVisible();
  });
});

test("the browser takes the page over without a warning, and nothing in it moves until the drawing is there", async ({
  page,
}) => {
  const { errors, violations } = watch(page);
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
  });
  const go = await held(page);
  const { graph, drawing, summary, after } = parts(page);
  const boxes = () =>
    Promise.all([drawing, summary, after].map((part) => part.boundingBox()));
  const before = await boxes();
  await expect(drawing).toHaveAttribute("aria-busy", "true");
  await expect(graph.getByRole("button")).toHaveCount(0);
  go();
  await drawn(page);
  expect(await boxes()).toEqual(before);
  await expect(graph.getByRole("button", { name: "Zoom in" })).toBeVisible();
  // Closed, the text has no entries once the script is there
  await expect(parts(page).entries).toHaveCount(0);
  await expect.poll(violations).toEqual([]);
  expect(warnings.filter((text) => /svelte|hydrat/i.test(text))).toEqual([]);
  expect(errors).toEqual([]);
});

test("a text that the user has opened before the script was there stays open, has its buttons then, and closes", async ({
  page,
}) => {
  const { errors } = watch(page);
  const go = await held(page);
  const { summary, entries } = parts(page);
  await summary.click();
  await expect(entries).toHaveCount(3);
  await expect(entries.first()).toBeVisible();
  go();
  await drawn(page);
  await expect(entries).toHaveCount(3);
  await expect(summary).toBeFocused();
  await entries.getByRole("button", { name: "Heart, organ" }).click();
  await summary.click();
  await expect(entries).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("axe finds no violation in the page before its script is there", async ({
  page,
}) => {
  await held(page);
  await parts(page).summary.click();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
