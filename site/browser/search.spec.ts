// The search with the graph it is for, on a small screen. The page's application selects the chosen node and flies to
// it; three nodes have colours of their own, by which the pixels of the drawing say where they stand. What the search
// does on its own is src/lib/GraphSearch.test.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { spots, watch, type Rgb } from "./page.ts";

const COLOURS = {
  aorta: [208, 0, 0],
  arch: [0, 0, 208],
  valve: [0, 160, 0],
} satisfies Record<string, Rgb>;

type Id = keyof typeof COLOURS;

test.use({ viewport: { width: 360, height: 640 } });

async function open(page: Page, query = "search") {
  const { errors, violations } = watch(page);
  await page.goto(`/?case=${query}`);
  const field = page.getByRole("combobox", { name: "Find a node" });
  await expect(field).toBeVisible();
  const events = page
    .getByRole("list", { name: "Events" })
    .getByRole("listitem");
  const options = page.getByRole("option");
  return { field, events, options, errors, violations };
}

async function openGraph(page: Page) {
  const opened = await open(page);
  const drawing = page.getByRole("img", { name: /^Found: / });
  await expect
    .poll(async () => Object.keys(await spots(drawing, COLOURS, ["arch"])))
    .toEqual(["arch"]);
  return { ...opened, drawing };
}

// Whether a node stands in the middle of the drawing
const centred = async (drawing: Locator, id: Id) => {
  const { width, height } = (await drawing.boundingBox())!;
  const at = (await spots(drawing, COLOURS, [id]))[id];
  return (
    !!at && Math.abs(at.x - width / 2) < 5 && Math.abs(at.y - height / 2) < 5
  );
};

test("with the keyboard alone, typing leads to the chosen node in the middle of the graph", async ({
  page,
  browserName,
}) => {
  const { field, events, options, drawing, errors } = await openGraph(page);
  await expect(page.getByText("Find a node", { exact: true })).toBeVisible();
  await expect.poll(() => centred(drawing, "arch")).toBe(false);
  // WebKit, as Safari, takes Tab to every control only with Alt
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(field).toBeFocused();
  await page.keyboard.type("aor");
  await expect(options).toHaveText(["Aorta", "Aortic arch", "Aortic valve"]);

  // The first Escape keeps what was typed, whatever the browser would do to the field; the second empties it
  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);
  await expect(field).toHaveValue("aor");
  await page.keyboard.press("Escape");
  await expect(field).toHaveValue("");

  await page.keyboard.type("aor");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("Aortic arch");
  await expect(field).toBeFocused();
  await expect(options).toHaveCount(0);
  await expect(events).toHaveText(["chose arch"]);
  await expect.poll(() => centred(drawing, "arch")).toBe(true);
  // With a drawing flyTo() moves the view alone: the focus is still in the field, and the text still closed
  await expect(field).toBeFocused();
  await expect(
    page.getByRole("group", { name: "Found" }).getByRole("listitem"),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a pointer's press on an option chooses it, and the focus stays in the field", async ({
  page,
}) => {
  const { field, events, options, drawing, errors } = await openGraph(page);
  await field.fill("aor");
  await page.getByRole("option", { name: "Aortic valve" }).click();
  await expect(events).toHaveText(["chose valve"]);
  await expect(field).toHaveValue("Aortic valve");
  await expect(field).toBeFocused();
  await expect(options).toHaveCount(0);
  await expect.poll(() => centred(drawing, "valve")).toBe(true);
  expect(errors).toEqual([]);
});

test("Enter in the field sends no form around it, with several matches, with none and with one", async ({
  page,
}) => {
  const { field, events, options } = await open(page);
  await field.fill("aor");
  await expect(options).toHaveCount(3);
  await field.press("Enter");
  await field.fill("spleen");
  await expect(options).toHaveCount(0);
  await field.press("Enter");
  // The only match is chosen
  await field.fill("colo");
  await expect(options).toHaveCount(1);
  await field.press("Enter");
  // And nothing else happened: the form's own button is what sends it
  await expect(events).toHaveText(["chose colon"]);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(events).toHaveText(["chose colon", "form sent"]);
});

test("the open list lies over the page and the graph, moving neither, with every option in reach and 24 px high", async ({
  page,
}) => {
  const { field, options, drawing } = await openGraph(page);
  const before = (await drawing.boundingBox())!;
  await field.fill("o");
  await expect(options).toHaveCount(6);
  await expect.poll(() => drawing.boundingBox()).toEqual(before);
  // It is over the drawing
  await expect
    .poll(async () => {
      const last = (await options.last().boundingBox())!;
      return last.y + last.height > before.y;
    })
    .toBe(true);
  for (const option of await options.all()) {
    await expect(option).toBeInViewport({ ratio: 0.99 });
    // Playwright's own check that a press would reach it: nothing lies over it and nothing cuts it off
    await option.click({ trial: true, timeout: 5000 });
    await expect
      .poll(async () => {
        const { width, height } = (await option.boundingBox())!;
        return Math.min(width, height);
      })
      .toBeGreaterThanOrEqual(24);
  }
});

for (const [width, query] of [
  [1000, "search-bar"],
  // The field gives way to the button beside it
  [280, "search-bar"],
  [320, "search"],
] as const)
  test(`while one types nothing beside or below the field moves, on ?case=${query} ${width} px wide, and what is said has all of it to be read`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 });
    const { field, options, errors } = await open(page, query);
    const said = page.locator("form").getByRole("status");
    const others = [
      field,
      page.getByRole("button", { name: "Send" }),
      page.getByRole("img", { name: /^Found: / }),
    ];
    const places = () => Promise.all(others.map((one) => one.boundingBox()));
    await expect(others[2]).toBeVisible();
    const before = await places();
    for (const [typed, matches, words] of [
      ["o", 6, "6 nodes found"],
      ["spleen", 0, "No node found"],
    ] as const) {
      await field.fill(typed);
      await expect(said).toHaveText(words);
      await expect(options).toHaveCount(matches);
      await expect.poll(places).toEqual(before);
      // On a ground of its own, inside the window, and under nothing, as a press would find
      expect(
        await said.evaluate((element) => {
          const { left, right, top, bottom } = element.getBoundingClientRect();
          const middle = [(left + right) / 2, (top + bottom) / 2] as const;
          return {
            inside: left >= 0 && right <= innerWidth,
            wide: document.documentElement.scrollWidth <= innerWidth,
            onTop: element.contains(document.elementFromPoint(...middle)),
            ground: getComputedStyle(element).backgroundColor,
          };
        }),
      ).toEqual({
        inside: true,
        wide: true,
        onTop: true,
        ground: "rgb(255, 255, 255)",
      });
      // A press on it closes nothing
      await said.click();
      await expect(field).toBeFocused();
      await expect(said).toHaveText(words);
      await expect(options).toHaveCount(matches);
      // Nor does it lie over a match
      for (const option of await options.all())
        await option.click({ trial: true, timeout: 5000 });
    }
    await field.fill("");
    await expect(said).toHaveText("");
    await expect
      .poll(async () => (await said.boundingBox())?.height ?? 0)
      .toBe(0);
    expect(errors).toEqual([]);
  });

for (const colorScheme of ["light", "dark"] as const) {
  test(`in the ${colorScheme} colour scheme axe finds no violation, with the list open and an option active`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const { field, options, errors, violations } = await open(page);
    await field.fill("aor");
    await field.press("ArrowDown");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await expect.poll(violations).toEqual([]);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const forcedColors of ["none", "active"] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`with forced colours ${forcedColors} in the ${colorScheme} scheme, the active option is told from the others`, async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors, colorScheme });
      const { field, options } = await open(page);
      await field.fill("aor");
      await expect(options).toHaveCount(3);
      const second = options.nth(1);
      const look = async () => (await second.screenshot()).toString("base64");
      const plain = await look();
      await field.press("ArrowDown");
      await field.press("ArrowDown");
      await expect(second).toHaveAttribute("aria-selected", "true");
      await expect.poll(look).not.toBe(plain);
      await field.press("ArrowDown");
      await expect.poll(look).toBe(plain);
    });
  }
}

test("the active option has a frame, and no other", async ({ page }) => {
  const { field, options } = await open(page);
  await field.fill("aor");
  await expect(options).toHaveCount(3);
  const framed = () =>
    options.evaluateAll((all) =>
      all.map((one) => getComputedStyle(one).outlineStyle !== "none"),
    );
  await expect.poll(framed).toEqual([false, false, false]);
  await field.press("ArrowUp");
  await expect.poll(framed).toEqual([false, false, true]);
});

// What "stays usable" is measured by: not a time, but that the page holds no more options than are shown however many
// nodes match, and that keys typed one by one end in the right answer within the specs' ordinary timeouts
test("with 5,000 nodes, typing key by key ends in ten matches of all there are, and more to ask for, and one can be chosen", async ({
  page,
}) => {
  const { field, events, options, errors } = await open(page, "search-many");
  await field.pressSequentially("node 4");
  await expect(options).toHaveCount(11);
  await expect(options.last()).toHaveText("Show 90 more");
  await expect(page.getByRole("status")).toContainText("1111");
  await field.pressSequentially("999");
  await expect(options).toHaveText(["Node 4999"]);
  await field.press("Enter");
  await expect(events).toHaveText(["chose n4999"]);
  expect(errors).toEqual([]);
});

test("on a low page the list scrolls: the active option is in reach, and a press beside the options closes nothing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 260 });
  const { field, options } = await open(page);
  await field.fill("o");
  await expect(options).toHaveCount(6);
  await field.press("ArrowUp");
  await expect(options.last()).toHaveAttribute("aria-selected", "true");
  await expect(options.last()).toBeInViewport({ ratio: 0.9 });
  const list = page.getByRole("listbox");
  const { x, y, width } = (await list.boundingBox())!;
  // Where a scroll bar is, in the browsers that show one; let go elsewhere, so that no option is chosen
  await page.mouse.move(x + width - 3, y + 5);
  await page.mouse.down();
  await expect(field).toBeFocused();
  await expect(options).toHaveCount(6);
  await page.mouse.move(1, 1);
  await page.mouse.up();
  expect((await list.boundingBox())!.height).toBeLessThan(260);
});

test("long labels do not widen a narrow page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 640 });
  const { field, options } = await open(page);
  await field.fill("follic");
  await expect(options).toHaveCount(1);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(375);
});

test("a list that was scrolled shows the best matches again when the query changes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 260 });
  await page.goto("/?case=search-many");
  const field = page.getByRole("combobox");
  const options = page.getByRole("option");
  await field.pressSequentially("nod");
  await field.press("ArrowUp");
  await expect(options.first()).not.toBeInViewport();
  await field.pressSequentially("e");
  await expect(options).toHaveCount(11);
  await expect(options.first()).toBeInViewport({ ratio: 0.9 });
});
