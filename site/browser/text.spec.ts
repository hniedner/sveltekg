// The graph as text: its links, which move the focus, and what it does where there is no drawing. What it lists is
// src/lib/GraphView.test.ts and src/lib/text.test.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { watch, withoutWebGL2 } from "./page.ts";

// Low, so that an entry further down is out of view
test.use({ viewport: { width: 640, height: 480 } });

const UNSUPPORTED = /cannot draw the graph/;

function parts(page: Page, label = "Text") {
  const graph = page.getByRole("group", { name: label, exact: true });
  return {
    graph,
    summary: graph.getByText(/^Graph as text/),
    entries: graph.getByRole("listitem"),
    // A node's own button, and the button in another node's entry that leads to it
    own: (name: string) =>
      graph
        .locator(".skg-name")
        .filter({ hasText: new RegExp(`^\\s*${name}`) }),
    link: (relation: string, name: string) =>
      graph
        .getByRole("group", { name: new RegExp(`^${relation}`) })
        .getByRole("button", { name, exact: true }),
  };
}

const events = (page: Page) =>
  page.getByRole("list", { name: "Events" }).getByRole("listitem");

// An entry that has no button of its own takes the focus itself. By its element: its text is that of its links too
const focusedEntry = (graph: Locator) => graph.locator("li:focus");

async function press(link: Locator) {
  await expect(link).toBeVisible();
  await link.click();
}

for (const drawn of [true, false]) {
  for (const [query, takes] of [
    ["text", "the button of its node's entry"],
    ["text-plain", "its node's entry"],
  ] as const) {
    test(`${drawn ? "under" : "without"} a drawing, a link moves the focus to ${takes} and into view, and leaves the address and the history alone`, async ({
      page,
    }) => {
      const { errors, violations } = watch(page);
      if (!drawn) await withoutWebGL2(page);
      const address = `/?case=${query}#here`;
      await page.goto(address);
      const { graph, summary, entries, own, link } = parts(page);
      if (drawn) {
        await expect(graph.getByRole("img")).toHaveAttribute(
          "aria-busy",
          "false",
        );
        // Closed, it has no entries
        await expect(entries).toHaveCount(0);
        await summary.click();
      } else await expect(graph.getByText(UNSUPPORTED)).toBeVisible();
      const steps = () => page.evaluate(() => history.length);
      const before = await steps();

      const arrivedAt = async (name: string) => {
        const target = query === "text" ? own(name) : focusedEntry(graph);
        await expect(target).toBeFocused();
        await expect(target).toHaveText(new RegExp(`^\\s*${name}`));
        await expect(target).toBeInViewport();
      };
      await press(link("part_of", "Chest"));
      await arrivedAt("Chest");
      // The way back
      await press(link("part_of", "Heart"));
      await arrivedAt("Heart");

      await expect(page).toHaveURL(address);
      await expect.poll(steps).toBe(before);
      // A link is no click on the node
      await expect(events(page)).toHaveCount(0);
      await expect.poll(violations).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test("under a drawing, an entry's button is a click on its node, which the application selects", async ({
  page,
}) => {
  await page.goto("/?case=text");
  const { summary, own } = parts(page);
  await summary.click();
  await expect(own("Heart")).toHaveAttribute("aria-pressed", "false");
  await own("Heart").click();
  await expect(own("Heart")).toHaveAttribute("aria-pressed", "true");
  await own("Organ").click({ modifiers: ["Shift"] });
  await expect(own("Organ")).toHaveAttribute("aria-pressed", "true");
  await expect(own("Heart")).toHaveAttribute("aria-pressed", "true");
  await expect(events(page)).toHaveText([
    "click Heart",
    "click Organ additive",
  ]);
});

test("the keyboard gets past a long text with one key and is back at its summary with another", async ({
  page,
  browserName,
}) => {
  await withoutWebGL2(page);
  await page.goto("/?case=text");
  const { graph, summary } = parts(page);
  await expect(summary).toBeVisible();
  await summary.focus();
  // WebKit, as Safari, takes Tab to every control only with Alt
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await page.keyboard.press(tab);
  await expect(
    graph.getByRole("button", { name: "To the end of the text" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  const last = graph.getByRole("button", { name: "To the start of the text" });
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport();
  await page.keyboard.press(tab);
  await expect(graph.locator(":focus")).toHaveCount(0);
  await last.press("Enter");
  await expect(summary).toBeFocused();
  await expect(summary).toBeInViewport();
});

test("a text with a largest height scrolls in itself, by the wheel and with the focus, lets the page scroll on at its end, and is printed whole", async ({
  page,
}) => {
  await withoutWebGL2(page);
  await page.goto("/?case=text");
  const { graph, own } = parts(page);
  await expect(own("Heart")).toBeVisible();
  const list = graph.locator("details > ul");
  const height = async () => (await list.boundingBox())!.height;
  const whole = await height();
  expect(whole).toBeGreaterThan(600);
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--skg-text-height", "200px"),
  );
  // Firefox has it a hundred-thousandth more
  await expect.poll(height).toBeLessThan(200.01);
  const scrolled = () => list.evaluate(({ scrollTop }) => scrollTop);
  const paged = () => page.evaluate(() => window.scrollY);
  // The page itself has something to scroll
  await page.setViewportSize({ width: 640, height: 260 });
  await own("Heart").focus();
  await own("Chest").focus();
  await expect(own("Chest")).toBeInViewport();
  expect(await scrolled()).toBeGreaterThan(400);
  // At its end the wheel is the page's
  await list.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await page.evaluate(() => window.scrollTo(0, 0));
  const { x, y } = (await list.boundingBox())!;
  await page.mouse.move(x + 50, y + 20);
  await page.mouse.wheel(0, 100);
  await expect.poll(paged).toBeGreaterThan(0);
  await page.emulateMedia({ media: "print" });
  await expect.poll(height).toBeGreaterThanOrEqual(whole);
});

test("the other nodes in an entry have the look of links", async ({ page }) => {
  await withoutWebGL2(page);
  await page.goto("/?case=text");
  const { link } = parts(page);
  await expect(link("is_a", "Organ")).toHaveCSS(
    "text-decoration-line",
    "underline",
  );
});

test("two graphs with the same ids, odd ones too, keep to their own entries, and no DOM id is there twice", async ({
  page,
}) => {
  await withoutWebGL2(page);
  await page.goto("/?case=text-two");
  for (const label of ["Second", "First"]) {
    const { own, link } = parts(page, label);
    for (const name of ["Proto", "Spaced", "Empty", "One"]) {
      await press(link("is_a", name));
      await expect(own(name)).toBeFocused();
    }
  }
  await expect
    .poll(() =>
      page.evaluate(() => {
        const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
        return ids.filter((id, index) => ids.indexOf(id) !== index);
      }),
    )
    .toEqual([]);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const query of ["text-two", "text-plain"]) {
    test(`in the ${colorScheme} colour scheme axe finds no violation in the open text of ?case=${query}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await withoutWebGL2(page);
      await page.goto(`/?case=${query}`);
      await expect(
        page.getByRole("group", { name: "is_a:" }).first(),
      ).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test("without a drawing, the node chosen in the search has its entry focused, also when the user has closed the text", async ({
  page,
}) => {
  const { errors } = watch(page);
  await withoutWebGL2(page);
  await page.goto("/?case=search");
  const { graph, summary, entries } = parts(page, "Found");
  await expect(graph.getByText(UNSUPPORTED)).toBeVisible();
  await expect(entries).toHaveCount(6);
  await summary.click();
  await expect(entries).toHaveCount(0);
  const field = page.getByRole("combobox", { name: "Find a node" });
  await field.fill("aor");
  await page.getByRole("option", { name: "Aortic valve" }).click();
  await expect(events(page)).toHaveText(["chose valve"]);
  await expect(focusedEntry(graph)).toHaveText("Aortic valve, selected");
  await expect(focusedEntry(graph)).toBeInViewport();
  expect(errors).toEqual([]);
});

test("without a drawing, the legend hides nodes and edges from the text and brings them back", async ({
  page,
}) => {
  const { errors } = watch(page);
  await withoutWebGL2(page);
  await page.goto("/?case=legend");
  const { graph, summary } = parts(page, "Types");
  const entry = (name: string) =>
    page
      .getByRole("group", { name: "Legend", exact: true })
      .getByRole("button", { name, exact: true });
  // Each edge has a link at both its nodes. The page listens to no click, so the text has no other buttons
  const links = graph.getByRole("button");
  await expect(summary).toHaveText("Graph as text: 6 nodes, 3 edges");
  await expect(links).toHaveCount(6);
  await entry("Vessel").click();
  await expect(summary).toHaveText("Graph as text: 5 nodes, 2 edges");
  await expect(links).toHaveCount(4);
  await entry("part of").click();
  await expect(summary).toHaveText("Graph as text: 5 nodes, 0 edges");
  await expect(links).toHaveCount(0);
  await entry("Vessel").click();
  await entry("part of").click();
  await expect(summary).toHaveText("Graph as text: 6 nodes, 3 edges");
  await expect(links).toHaveCount(6);
  expect(errors).toEqual([]);
});

test("the text and the legend call the types of nodes and edges by the same words", async ({
  page,
}) => {
  await withoutWebGL2(page);
  await page.goto("/?case=legend");
  const { graph, entries } = parts(page, "Types");
  const legend = page.getByRole("group", { name: "Legend", exact: true });
  for (const name of ["Organ", "is a", "part of"])
    await expect(legend.getByRole("button", { name })).toBeVisible();
  await expect(entries.first()).toContainText(
    /^\s*Node without a label, Organ/,
  );
  await expect(graph.getByText("is a:", { exact: true })).toBeVisible();
  await expect(graph.getByText("part of:", { exact: true })).toHaveCount(2);
});

test("a selected node's name looks unlike the others", async ({ page }) => {
  await withoutWebGL2(page);
  await page.goto("/?case=text");
  const { own } = parts(page);
  const heart = own("Heart");
  await expect(heart).toBeVisible();
  await own("Organ").click();
  await page.mouse.move(0, 0);
  const before = await heart.screenshot();
  await heart.dispatchEvent("click");
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  expect((await heart.screenshot()).equals(before)).toBe(false);
});
