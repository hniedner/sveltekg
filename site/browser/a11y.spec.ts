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
