// The strict policy in a real browser, against the site's build as its server sends it.
import { expect, test, type Page } from "@playwright/test";

interface Violation {
  directive: string;
  blocked: string;
}
const violations = (page: Page): Promise<Violation[] | undefined> =>
  page.evaluate(() => (window as unknown as { __csp?: Violation[] }).__csp);

test("the server sends the strict policy", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.headers()["content-security-policy"]).toBe(
    "default-src 'self'; script-src 'self'; style-src 'self'",
  );
});

// The proof that a violation would be seen: without it the test below could pass with a deaf listener
test("the canary page's inline style is reported as a violation", async ({
  page,
}) => {
  await page.goto("/canary.html");
  await expect
    .poll(async () =>
      (await violations(page))?.some((v) =>
        v.directive.startsWith("style-src"),
      ),
    )
    .toBe(true);
});

test("the page with the graph raises no violation", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("group", { name: "Anatomy sample" }),
  ).toBeVisible();
  expect(await violations(page)).toEqual([]);
});
