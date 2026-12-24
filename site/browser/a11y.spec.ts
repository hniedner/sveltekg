// axe's automated checks on the page with the graph. They find only what a machine can find.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("axe finds no violation on the page with the graph", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("group", { name: "Anatomy sample" }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("the package's stylesheet reaches the graph", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("group", { name: "Anatomy sample" })).toHaveCSS(
    "border-top-style",
    "solid",
  );
});

test("axe finds no violation with the drawing and its text open", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("img", { name: "Anatomy sample: 3 nodes, 2 edges" }),
  ).toBeVisible();
  await page.getByText("Graph as text: 3 nodes, 2 edges").click();
  await expect(
    page
      .getByRole("group", { name: "is_a:" })
      .getByRole("button", { name: "Organ" }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("a token set above the graph reaches it", async ({ page }) => {
  await page.goto("/");
  const drawing = page.getByRole("img", { name: /^Anatomy sample: / });
  await expect(drawing).toHaveCSS("height", "384px");
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--skg-height", "100px"),
  );
  await expect(drawing).toHaveCSS("height", "100px");
});
