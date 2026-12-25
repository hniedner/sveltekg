// A graph where a pixel of the page is not one of the window's, or of the screen's, and in a shadow root: what is under the
// pointer is what is seen there.
import { expect, test, type Page } from "@playwright/test";
import { atRest, decode, like, search, settle, type Rgb } from "./page.ts";

test.use({ hasTouch: true });

const COLOURS: Record<string, Rgb> = {
  red: [208, 0, 0],
  blue: [0, 0, 208],
  green: [0, 160, 0],
};

// Where the node is seen in the window: the screen's pixels to one of the window's are those of the picture
async function seen(page: Page, id: string) {
  const { width } = page.viewportSize()!;
  const shot = await decode(page, (await page.screenshot()).toString("base64"));
  const box = search(shot, 0).find(like(COLOURS[id]));
  const ratio = shot.width / width;
  return box.count === 0
    ? undefined
    : {
        x: (box.left + box.width / 2) / ratio,
        y: (box.top + box.height / 2) / ratio,
      };
}

async function pressEach(page: Page): Promise<void> {
  const said = page.locator("output").first();
  for (const id of Object.keys(COLOURS)) {
    await expect.poll(() => seen(page, id)).toBeDefined();
    const { x, y } = (await seen(page, id))!;
    await page.mouse.click(x, y);
    await expect(said).toContainText(id);
    await page.mouse.click(x, y, { button: "right" });
    await expect(said).toContainText(`${id} ${id}`);
  }
  for (const id of Object.keys(COLOURS).reverse()) {
    const { x, y } = (await seen(page, id))!;
    await page.touchscreen.tap(x, y);
    await expect(said).toContainText(new RegExp(`^${id} `));
  }
}

for (const place of ["column", "zoom", "scale", "scrolled", "shadow"])
  test(`${place}: a press, a secondary one and a tap are on the node that is seen there`, async ({
    page,
  }) => {
    await page.goto(`/?case=placed-${place}`);
    // In the middle of the window and of what scrolls it
    await page
      .getByRole("application")
      .evaluate((element) => element.scrollIntoView({ block: "center" }));
    await pressEach(page);
    await expect(page.locator("output").first()).toHaveText("red green");
  });

for (const place of ["column", "zoom", "scale", "scrolled"])
  test(`${place}: what the mouse comes to is the node that is seen, and the wheel and a drag of the view keep what is under it`, async ({
    page,
  }) => {
    await page.goto(`/?case=placed-${place}`);
    await page
      .getByRole("application")
      .evaluate((element) => element.scrollIntoView({ block: "center" }));
    const pointed = page.getByLabel("Pointed");
    for (const id of Object.keys(COLOURS)) {
      await expect.poll(() => seen(page, id)).toBeDefined();
      const { x, y } = (await seen(page, id))!;
      await page.mouse.move(x, y);
      await expect(pointed).toHaveText(id);
    }
    // On the ground beside the last one, and away from the edge, where its name would come over it
    const from = (await seen(page, "green"))!;
    const ground = { x: from.x - 40, y: from.y };
    await page.mouse.move(ground.x, ground.y);
    await page.mouse.down();
    await page.mouse.move(ground.x - 1, ground.y);
    await page.mouse.move(ground.x - 25, ground.y - 15, { steps: 5 });
    await page.mouse.move(ground.x - 25, ground.y - 15);
    await settle(page);
    const dragged = (await seen(page, "green"))!;
    expect(Math.abs(dragged.x - from.x + 25)).toBeLessThan(5);
    expect(Math.abs(dragged.y - from.y + 15)).toBeLessThan(5);
    await page.mouse.up();
    const rest = await atRest(page, () => seen(page, "green"));
    await page.mouse.move(rest!.x, rest!.y);
    for (let turn = 0; turn < 2; turn += 1) {
      await page.mouse.wheel(0, -120);
      await atRest(page, () => seen(page, "green"));
    }
    const closer = (await seen(page, "green"))!;
    expect(Math.abs(closer.x - rest!.x)).toBeLessThan(5);
    expect(Math.abs(closer.y - rest!.y)).toBeLessThan(5);
  });

for (const place of ["column", "zoom", "scale", "scrolled"])
  test(`${place}: a menu opens where it was asked for`, async ({ page }) => {
    await page.goto(`/?case=placed-${place}-menu`);
    await page
      .getByRole("application")
      .evaluate((element) => element.scrollIntoView({ block: "center" }));
    // A narrow menu far to the right: what is lost of its width by rounding would have it stand elsewhere
    await expect.poll(() => seen(page, "green")).toBeDefined();
    const { x, y } = (await seen(page, "green"))!;
    await page.mouse.click(x, y, { button: "right" });
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    const box = (await menu.boundingBox())!;
    expect(Math.abs(box.x - x)).toBeLessThan(1);
    expect(Math.abs(box.y - y)).toBeLessThan(1);
  });

test("a node goes with the pointer where the page shows the graph at another scale", async ({
  page,
}) => {
  await page.goto("/?case=placed-zoom");
  await expect.poll(() => seen(page, "red")).toBeDefined();
  const { x, y } = (await seen(page, "red"))!;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // The drag begins with the first move, by which the node stays behind
  await page.mouse.move(x + 1, y);
  await page.mouse.move(x + 30, y - 20, { steps: 4 });
  await page.mouse.move(x + 60, y - 40, { steps: 4 });
  await page.mouse.up();
  await settle(page);
  const there = (await seen(page, "red"))!;
  expect(Math.abs(there.x - x - 60)).toBeLessThan(4);
  expect(Math.abs(there.y - y + 40)).toBeLessThan(4);
});

// Only Chromium's protocol can change them. Elsewhere it is by script: the page says so, and the screen stays as it is
async function setRatio(page: Page, isReal: boolean, ratio: number) {
  if (!isReal)
    return page.evaluate((value) => {
      const how = { configurable: true, value };
      Object.defineProperty(window, "devicePixelRatio", how);
      window.dispatchEvent(new Event("resize"));
    }, ratio);
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setDeviceMetricsOverride", {
    ...{ ...page.viewportSize()!, deviceScaleFactor: ratio, mobile: false },
  });
}

for (const place of ["column", "zoom", "scrolled"])
  for (const ratios of [
    [0.9, 2],
    [1.25, 1],
  ])
    test(`${place}: after a zoom of the page, or on another screen, a press is on the node that is seen: ${ratios.join(", then ")}`, async ({
      page,
      browserName,
    }) => {
      await page.goto(`/?case=placed-${place}`);
      await page
        .getByRole("application")
        .evaluate((element) => element.scrollIntoView({ block: "center" }));
      await expect.poll(() => seen(page, "red")).toBeDefined();
      for (const ratio of ratios) {
        await setRatio(page, browserName === "chromium", ratio);
        await expect
          .poll(() => page.evaluate(() => window.devicePixelRatio))
          .toBeCloseTo(ratio, 5);
        await settle(page);
        await pressEach(page);
      }
    });

test.describe("in a shadow root", () => {
  const heights = (page: Page) =>
    page.locator(".host").evaluate((host) => {
      const of = (name: string) =>
        host.shadowRoot!.querySelector(name)!.getBoundingClientRect().height;
      return { drawing: of(".skg-drawing"), all: of(".skg") };
    });

  test("--skg-height is the height of the drawing, as in the page, also with the text open", async ({
    page,
  }) => {
    await page.goto("/?case=placed-shadow-300px");
    await expect.poll(async () => (await heights(page)).drawing).toBe(300);
    await page.getByText(/^Graph as text/).click();
    await expect
      .poll(async () => (await heights(page)).all)
      .toBeGreaterThan(400);
    expect((await heights(page)).drawing).toBe(300);
  });

  test("a percentage is a share of the place around the graph", async ({
    page,
  }) => {
    await page.goto("/?case=placed-shadow-100%25");
    await expect.poll(async () => (await heights(page)).all).toBe(500);
    expect((await heights(page)).drawing).toBeGreaterThan(400);
  });
});
