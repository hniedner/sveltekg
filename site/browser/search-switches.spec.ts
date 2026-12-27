// What of the two switches only a browser can show: presses where the pointer or finger is, Tab and Space, what stays
// in its place, what covers what, and colours. What they find is src/lib/search-switches.test.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { watch } from "./page.ts";

test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });

async function open(page: Page, query = "search-switches") {
  const { errors, violations } = watch(page);
  await page.goto(`/?case=${query}`);
  const field = page.getByRole("combobox", { name: "Find a node" });
  await expect(field).toBeVisible();
  const options = page.getByRole("option");
  const exact = page.getByRole("checkbox", { name: "Exact" });
  const cased = page.getByRole("checkbox", { name: "Case sensitive" });
  return { field, options, exact, cased, errors, violations };
}

for (const how of ["click", "tap"] as const)
  test(`a ${how} on a switch or its word keeps the focus in the field and the list open, with what is found now`, async ({
    page,
  }) => {
    const { field, options, exact, errors } = await open(page);
    await field.fill("aorta");
    await expect(options).toHaveCount(1);
    await field.fill("aort");
    await expect(options).toHaveCount(3);
    await exact[how]();
    await expect(exact).toBeChecked();
    await expect(field).toBeFocused();
    await expect(options).toHaveCount(0);
    await expect(page.locator("form").getByRole("status")).toHaveText(
      "No node found",
    );
    await page.getByText("Exact", { exact: true })[how]();
    await expect(exact).not.toBeChecked();
    await expect(field).toBeFocused();
    await expect(options).toHaveText(["Aorta", "Aortic arch", "Aortic valve"]);
    expect(errors).toEqual([]);
  });

test("a list that was scrolled is shown from the top after a press on a switch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 300 });
  const { field, options, cased } = await open(page, "search-switches-many");
  await field.fill("Node");
  await field.press("ArrowUp");
  await expect(options.first()).not.toBeInViewport();
  await cased.click();
  await expect(cased).toBeChecked();
  await expect(options.first()).toBeInViewport({ ratio: 0.9 });
});

test("by keyboard, Tab goes from the field to the switches, the list closes, Space turns one, and an arrow key back in the field lists what is found now", async ({
  page,
  browserName,
}) => {
  // WebKit, as Safari, takes Tab to every control only with Alt
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const { field, options, exact, cased } = await open(page);
  await field.fill("aorta");
  await field.fill("aort");
  await expect(options).toHaveCount(3);
  await page.keyboard.press(tab);
  await expect(exact).toBeFocused();
  await expect(options).toHaveCount(0);
  await page.keyboard.press(tab);
  await expect(cased).toBeFocused();
  await page.keyboard.press("Space");
  await expect(cased).toBeChecked();
  await expect(options).toHaveCount(0);
  await page.keyboard.press(`Shift+${tab}`);
  await page.keyboard.press(`Shift+${tab}`);
  await expect(field).toBeFocused();
  await expect(options).toHaveCount(0);
  await field.press("ArrowDown");
  // In small letters "aort" is in no name, and in the id of one
  await expect(options).toHaveText(["Aorta"]);
});

test("a click on a switch while the focus is on the other one gives it the focus, as anywhere", async ({
  page,
}) => {
  const { exact, cased } = await open(page);
  await exact.focus();
  await page.getByText("Case sensitive", { exact: true }).click();
  await expect(cased).toBeChecked();
  await expect(exact).not.toBeFocused();
});

test("Enter on a switch sends no form around it and turns nothing", async ({
  page,
}) => {
  const { exact, cased } = await open(page);
  for (const one of [exact, cased]) {
    await one.focus();
    await one.press("Enter");
    await expect(one).not.toBeChecked();
  }
  const events = page
    .getByRole("list", { name: "Events" })
    .getByRole("listitem");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(events).toHaveText(["form sent"]);
});

for (const [width, query] of [
  [320, "search-switches"],
  [1000, "search-switches-bar"],
  [320, "search-switches-bar"],
] as const)
  test(`on ?case=${query} ${width} px wide nothing moves while one types, and the open list leaves both switches free`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 });
    const { field, options, exact, cased } = await open(page, query);
    const others = [
      field,
      exact,
      cased,
      page.getByRole("button", { name: "Send" }),
      page.getByRole("img", { name: /^Found: / }),
    ];
    const places = () => Promise.all(others.map((one) => one.boundingBox()));
    await expect(others[4]).toBeVisible();
    const before = await places();
    for (const [typed, matches] of [
      ["o", 6],
      ["spleen", 0],
    ] as const) {
      await field.fill(typed);
      await expect(options).toHaveCount(matches);
      await expect.poll(places).toEqual(before);
      for (const one of [exact, cased]) {
        await expect(one).toBeInViewport({ ratio: 1 });
        await one.click({ trial: true, timeout: 5000 });
      }
    }
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
  });

// What a press can hit: the box itself or its word, the larger of them by its shorter side
const target = (box: Locator) =>
  box.evaluate((input: HTMLInputElement) =>
    Math.max(
      ...[input, ...(input.labels ?? [])].map((one) => {
        const { width, height } = one.getBoundingClientRect();
        return Math.min(width, height);
      }),
    ),
  );

for (const forcedColors of ["none", "active"] as const)
  for (const colorScheme of ["light", "dark"] as const)
    test(`with forced colours ${forcedColors} in the ${colorScheme} scheme, axe finds nothing and each switch can be hit in 24 by 24 px`, async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors, colorScheme });
      const { field, options, exact, cased, errors, violations } =
        await open(page);
      await exact.check();
      await field.fill("aorta");
      await expect(options).toHaveCount(1);
      for (const one of [exact, cased])
        await expect.poll(() => target(one)).toBeGreaterThanOrEqual(24);
      await expect.poll(violations).toEqual([]);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
      expect(errors).toEqual([]);
    });
