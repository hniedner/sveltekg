// The drawing in a real browser, against the site's build under its strict policy. No reference images: the
// drawing's own screenshot is compared with its corner, where nothing is drawn.
import { expect, test, type Locator, type Page } from "@playwright/test";

// Whether the middle pixel, and whether any pixel, differs from the corner pixel. The screenshot is decoded in the
// page from its bytes, which loads no URL, so the policy has no say in it.
async function look(drawing: Locator) {
  const png = await drawing.screenshot();
  return drawing.page().evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes]));
    const { width, height } = image;
    const context = new OffscreenCanvas(width, height).getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    const pixels = new Uint32Array(data.buffer);
    // Three pixels in from the corner, clear of a border
    const corner = pixels[3 * width + 3];
    const middle = pixels[Math.floor(height / 2) * width + (width >> 1)];
    return {
      middle: middle !== corner,
      anywhere: pixels.some((pixel) => pixel !== corner),
    };
  }, png.toString("base64"));
}

// The policy violations (public/csp-listener.js) and the errors the page logged or threw
function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    // WebKit refuses the style Playwright puts in the page for each screenshot. The policy itself is checked from
    // the violations, before the first screenshot.
    if (message.text().startsWith("Refused to apply a stylesheet")) return;
    if (message.type() === "error") errors.push(message.text());
  });
  const violations = () =>
    page.evaluate(() => (window as unknown as { __csp: unknown[] }).__csp);
  return { errors, violations };
}

// Two frames: what the page had queued has run
const settle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );

const clicks = (page: Page) =>
  page.getByRole("list", { name: "Clicks" }).getByRole("listitem");

for (const [query, name, expected] of [
  ["", "Anatomy sample: 3 nodes, 2 edges", { anywhere: true }],
  ["?case=single", "Single node: 1 node, 0 edges", { middle: true }],
  ["?case=long", "Long label: 1 node, 0 edges", { middle: true }],
  ["?case=cjk", "Non-Latin label: 1 node, 0 edges", { middle: true }],
] as const) {
  test(`${name} is drawn without an error or a policy violation`, async ({
    page,
  }) => {
    const { errors, violations } = watch(page);
    await page.goto(`/${query}`);
    const drawing = page.getByRole("img", { name, exact: true });
    await expect(drawing).toBeVisible();
    // A canvas has no role. Once it is there the drawing library has set itself up
    await expect(drawing.locator("canvas").first()).toBeAttached();
    await settle(page);
    // Read before the first screenshot, which in WebKit raises a violation of its own
    await expect.poll(violations).toEqual([]);
    await expect.poll(() => look(drawing)).toMatchObject(expected);
    expect(errors).toEqual([]);
  });
}

test("a click on a node hands over the application's object, a click on empty canvas nothing", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/?case=single");
  const drawing = page.getByRole("img", { name: /^Single node: / });
  await expect(drawing).toBeVisible();
  await expect.poll(() => look(drawing)).toMatchObject({ middle: true });
  await drawing.click({ position: { x: 5, y: 5 } });
  // Two clicks in quick succession are a double click to the drawing, so the second would be no click
  await page.clock.fastForward(1000);
  await drawing.click();
  await expect(clicks(page)).toHaveText(["Heart: the application's object"]);
});

test("new data replaces the drawing and the text, and no data removes both", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.goto("/?case=change");
  const replace = page.getByRole("button", { name: "Replace the data" });
  const drawing = page.getByRole("img", { name: /^Changing data: / });
  await expect(drawing).toBeVisible();
  await expect.poll(() => look(drawing)).toMatchObject({ middle: true });

  // Three nodes on a circle leave the middle empty
  await replace.click();
  await expect(drawing).toHaveAccessibleName("Changing data: 3 nodes, 0 edges");
  await expect
    .poll(() => look(drawing))
    .toEqual({ middle: false, anywhere: true });
  await expect(page.getByText("Graph as text: 3 nodes, 0 edges")).toBeVisible();

  await replace.click();
  await expect(drawing).toHaveAccessibleName("Changing data: 1 node, 0 edges");
  await expect.poll(() => look(drawing)).toMatchObject({ middle: true });
  await drawing.click();
  await expect(clicks(page)).toHaveText(["Lung: the application's object"]);

  await replace.click();
  await expect(page.getByText("No graph to show")).toBeVisible();
  // A canvas has no role
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByText(/Graph as text/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a removed graph leaves no canvas and logs no error", async ({ page }) => {
  const { errors } = watch(page);
  await page.goto("/?case=change");
  const drawing = page.getByRole("img", { name: /^Changing data: / });
  await expect(drawing).toBeVisible();
  await expect.poll(() => look(drawing)).toMatchObject({ middle: true });
  await page.getByRole("button", { name: "Remove the graph" }).click();
  await expect(page.locator("canvas")).toHaveCount(0);
  // A listener or a frame the drawing left behind would run now
  await page.setViewportSize({ width: 640, height: 480 });
  await settle(page);
  expect(errors).toEqual([]);
});

test("the drawing follows its element's size, also when the window keeps its own", async ({
  page,
}) => {
  await page.goto("/?case=change");
  const drawing = page.getByRole("img", { name: /^Changing data: / });
  await expect(drawing).toBeVisible();
  await expect.poll(() => look(drawing)).toMatchObject({ middle: true });
  await page.getByRole("button", { name: "Narrow the graph" }).click();
  await expect(drawing).toHaveCSS("width", "298px");
  await expect.poll(() => look(drawing)).toMatchObject({ middle: true });
  await drawing.click();
  await expect(clicks(page)).toHaveText(["Heart: the application's object"]);
});
