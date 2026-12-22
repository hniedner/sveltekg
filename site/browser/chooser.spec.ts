// The layout chooser with the graph it is for. Each node of the page has a colour of its own, and its box is where it
// stands. The page lists what the graph reports by onlayout.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { spots, watch, type Rgb } from "./page.ts";

const COLOURS = {
  child: [208, 0, 0],
  parent: [0, 0, 208],
  top: [0, 160, 0],
} satisfies Record<string, Rgb>;

const IDS = ["child", "parent", "top"] as const;

async function open(page: Page) {
  const { errors, violations } = watch(page);
  await page.goto("/?case=chooser");
  const drawing = page.getByRole("img", { name: /^Chooser: / });
  const select = page.getByRole("combobox", { name: "Layout" });
  const reports = page
    .getByRole("list", { name: "Reported layouts" })
    .getByRole("listitem");
  await expect(reports).toHaveText(["force"]);
  return { drawing, select, reports, errors, violations };
}

const chosen = (page: Page, name: string) =>
  page.getByRole("option", { name, exact: true, selected: true });

test("a layout chosen with the keyboard lays the graph out anew", async ({
  page,
  browserName,
}) => {
  const { drawing, select, errors, violations } = await open(page);
  // The policy first: what a screenshot puts in the page is not the package's
  await expect.poll(violations).toEqual([]);
  // For a hierarchy to have something to rank; auto's force layout stays until it is chosen
  await page.getByRole("button", { name: "Make the edges rank" }).click();
  await page.getByRole("button", { name: "Let no type rank" }).focus();
  // WebKit, as Safari, takes Tab to every control only with Alt
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(select).toBeFocused();
  // A closed select takes the option that starts with the letter typed; the arrows would open it on some systems
  await page.keyboard.press("h");
  await expect(chosen(page, "Hierarchy")).toHaveCount(1);
  // Each parent above its child, with less aside than up
  await expect
    .poll(async () => {
      const { child, parent, top } = await spots(drawing, COLOURS, IDS);
      if (!child || !parent || !top) return "not all in view";
      return [
        [parent, child],
        [top, parent],
      ].every(([up, low]) => low.y - up.y > 30 + Math.abs(low.x - up.x));
    })
    .toBe(true);
  expect(errors).toEqual([]);
});

test("the graph reports the layout in force, once for each, and the chooser names it for auto", async ({
  page,
}) => {
  const { drawing, reports, errors } = await open(page);
  await expect(chosen(page, "Automatic (Force)")).toHaveCount(1);

  // New edges under the same nodes move nothing: the layout in force stays until the graph is laid out anew
  await page.getByRole("button", { name: "Make the edges rank" }).click();
  await drawing.scrollIntoViewIfNeeded();
  await expect(reports).toHaveText(["force"]);
  await page.getByRole("button", { name: "Lay out again" }).click();
  await expect(reports).toHaveText(["force", "hierarchy"]);
  await expect(chosen(page, "Automatic (Hierarchy)")).toHaveCount(1);

  // The options that auto reads lay the graph out at once
  await page.getByRole("button", { name: "Let no type rank" }).click();
  await expect(reports).toHaveText(["force", "hierarchy", "force"]);
  await expect(chosen(page, "Automatic (Force)")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("with a named layout that is the one reported, and the same one is not reported again", async ({
  page,
}) => {
  const { select, reports, errors } = await open(page);
  // By its name in the list, so auto's force and the force layout are one and the same
  await select.selectOption({ label: "Force" });
  await page.getByRole("button", { name: "Lay out again" }).click();
  await select.selectOption({ label: "Grid" });
  await expect(reports).toHaveText(["force", "grid"]);
  // Only auto's option names a layout
  await expect(
    page.getByRole("option", { name: "Automatic", exact: true }),
  ).toHaveCount(1);
  expect(errors).toEqual([]);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`in the ${colorScheme} colour scheme axe finds no violation`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await open(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}

test("the select is at least 24 px high and takes the package's tokens", async ({
  page,
}) => {
  const { select } = await open(page);
  await expect
    .poll(async () => (await select.boundingBox())!.height)
    .toBeGreaterThanOrEqual(24);
  await page.evaluate(() => {
    const { style } = document.documentElement;
    style.setProperty("--skg-surface", "rgb(17, 24, 39)");
    style.setProperty("--skg-text", "rgb(243, 244, 246)");
  });
  await expect(select).toHaveCSS("color", "rgb(243, 244, 246)");
  await expect(select).toHaveCSS("background-color", "rgb(17, 24, 39)");
});
