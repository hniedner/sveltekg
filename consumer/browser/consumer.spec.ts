// The packed package in an application of its own: rendered by the server, taken over in the browser, and drawn
import { expect, test } from "@playwright/test";

test.describe("as the server sends it", () => {
  test.use({ javaScriptEnabled: false });

  test("the page has the graph as text, and no style attribute", async ({
    page,
  }) => {
    const html = await (await page.goto("/"))!.text();
    expect(html).not.toMatch(/\sstyle=/);
    const text = page.locator("details");
    await expect(text).toContainText("Graph as text: 3 nodes, 2 edges");
    await expect(text).toContainText("Heart valve, part");
    await expect(text).toContainText("part_of: Heart");
  });
});

test("the application draws the graph, and its parts work together", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  // What the strict policy refuses is no error of the page
  await page.addInitScript(() => {
    const refused: string[] = [];
    Object.assign(window, { refused });
    document.addEventListener("securitypolicyviolation", (event) =>
      refused.push(`${event.violatedDirective} ${event.sourceFile}`),
    );
  });
  await page.goto("/");
  const drawing = page.getByRole("img", { name: "Anatomy: 3 nodes, 2 edges" });
  await expect(drawing.locator("canvas").first()).toBeAttached();
  await expect(
    page.getByRole("img", { name: "Overview of the graph" }),
  ).toBeVisible();
  // One node in the middle, in the drawing's own size
  await expect
    .poll(async () => (await drawing.boundingBox())?.height)
    .toBeGreaterThan(300);
  await page.getByRole("combobox", { name: /^Find/ }).fill("chest");
  await page.getByRole("option", { name: /Chest/ }).click();
  await expect(page.getByText("Chosen: C1")).toBeVisible();
  // Beside the nodes: the chosen one is in the middle
  await drawing.click({ button: "right", position: { x: 20, y: 20 } });
  await page.getByRole("menuitem", { name: "Show all" }).click();
  await expect(page.getByText("Shown whole: 1")).toBeVisible();
  expect(errors).toEqual([]);
  const refused = await page.evaluate(
    () => (window as unknown as { refused: string[] }).refused,
  );
  expect(refused).toEqual([]);
});

test("the programs for the graphics card come without their comments and indents", async ({
  page,
}) => {
  const files: Promise<string>[] = [];
  page.on("response", (response) => {
    if (/\.js$/.test(response.url())) files.push(response.text());
  });
  await page.goto("/");
  await expect(page.locator("canvas").first()).toBeAttached();
  const programs = (await Promise.all(files)).filter((code) =>
    code.includes("#version 300 es"),
  );
  expect(programs).not.toEqual([]);
  const isIndented = (code: string) => /(\\n|\n) +gl_Position/.test(code);
  expect(programs.some(isIndented)).toBe(false);
});
