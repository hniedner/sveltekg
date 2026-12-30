// The menu on its own page: where it stands, a real keyboard and pointer, and its looks. Its keys one by one are
// src/lib/GraphMenu.test.ts, and what opens it over a graph is context-menu.spec.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { inked, settle, watch } from "./page.ts";

const WINDOW = { width: 640, height: 480 };
test.use({ viewport: WINDOW });

const events = (page: Page) =>
  page.getByRole("list", { name: "Events" }).getByRole("listitem");

function parts(page: Page) {
  const menu = page.getByRole("menu", { name: "What to do" });
  return {
    menu,
    items: menu.getByRole("menuitem"),
    opener: page.getByRole("button", { name: "Open the menu" }),
    field: page.getByRole("textbox", { name: "Notes" }),
  };
}

// By the keyboard, which has the focus on the button in every engine
async function open(page: Page, query = "") {
  const { errors, violations } = watch(page);
  await page.goto(`/?case=menu-alone${query}`);
  const all = parts(page);
  await all.opener.press("Enter");
  await expect(all.menu).toBeVisible();
  await expect(all.items.first()).toBeFocused();
  return { ...all, errors, violations };
}

// It was closed once, and the application heard of nothing else but what is named
const closed = async (page: Page, ...chosen: string[]) => {
  await expect(parts(page).menu).toHaveCount(0);
  await expect
    .poll(async () => (await events(page).allTextContents()).sort())
    .toEqual([...chosen, "closed", "opened"].sort());
};

// How far the menu reaches out of the window, and how far it is from a point, in pixels
async function standing(page: Page, at: { x: number; y: number }) {
  const box = await parts(page).menu.boundingBox();
  if (!box) return undefined;
  const { width, height } = page.viewportSize()!;
  const [right, bottom] = [box.x + box.width, box.y + box.height];
  return {
    out: Math.max(0, -box.x, -box.y, right - width, bottom - height),
    away: Math.max(0, box.x - at.x, at.x - right, box.y - at.y, at.y - bottom),
    after: box.x >= at.x - 1 && box.y >= at.y - 1,
  };
}

const { width, height } = WINDOW;
for (const [name, x, y] of [
  ["the top left corner", 0, 0],
  ["the top right corner", width - 1, 0],
  ["the bottom left corner", 0, height - 1],
  ["the bottom right corner", width - 1, height - 1],
  ["the right edge", width - 5, 200],
  ["the bottom edge", 200, height - 5],
] as const) {
  test(`opened at ${name}, it is all inside the window and at that point`, async ({
    page,
  }) => {
    const { items } = await open(page, `&x=${x}&y=${y}`);
    await expect
      .poll(async () => (await standing(page, { x, y }))?.out)
      .toBe(0);
    await expect
      .poll(async () => (await standing(page, { x, y }))?.away)
      .toBeLessThanOrEqual(8);
    await expect(items.last()).toBeInViewport({ ratio: 0.99 });
  });
}

test("with room, it begins at the point where it is opened, also on a page that is scrolled", async ({
  page,
}) => {
  const at = { x: 200, y: 150 };
  await page.goto(`/?case=menu-alone&x=${at.x}&y=${at.y}`);
  const { opener, menu } = parts(page);
  await opener.focus();
  await page.evaluate(() => window.scrollTo(0, 40));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(40);
  // Its event comes with a frame, and would close the menu
  await settle(page);
  await opener.press("Enter");
  await expect(menu).toBeVisible();
  await expect
    .poll(() => standing(page, at))
    .toMatchObject({ out: 0, after: true });
  await expect
    .poll(async () => (await standing(page, at))?.away)
    .toBeLessThanOrEqual(8);
});

test("whose words change in the step that opens it, as with a node's name in them, it is all inside the window", async ({
  page,
}) => {
  const at = { x: width - 5, y: height - 5 };
  const { items } = await open(page, `&x=${at.x}&y=${at.y}&named`);
  await expect(items.first()).toHaveText("Expand what is under Heart");
  await expect.poll(async () => (await standing(page, at))?.out).toBe(0);
  await expect
    .poll(async () => (await standing(page, at))?.away)
    .toBeLessThanOrEqual(8);
});

test("opened at a point outside the window, as below a button that is partly in view, it is inside", async ({
  page,
}) => {
  await open(page, `&x=-30&y=${height + 30}`);
  await expect
    .poll(async () => (await standing(page, { x: 0, y: 0 }))?.out)
    .toBe(0);
});

test("larger than the window, it is inside and scrolls to the item that has the focus, which does not close it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 200 });
  const { items } = await open(page, "&x=300&y=100&items=40&long");
  await expect
    .poll(async () => (await standing(page, { x: 300, y: 100 }))?.out)
    .toBe(0);
  for (const [key, item] of [
    ["End", items.last()],
    ["Home", items.first()],
    ["ArrowUp", items.last()],
  ] as const) {
    await page.keyboard.press(key);
    await expect(item).toBeFocused();
    await expect(item).toBeInViewport({ ratio: 0.9 });
  }
  await settle(page);
  await expect(events(page)).toHaveText(["opened"]);
  await page.keyboard.press("Enter");
  await closed(page, "chose Go to 39");
});

test("items that change while it is open are inside the window too, and where the one that had the focus is gone the menu itself has it", async ({
  page,
}) => {
  const at = { x: width - 30, y: height - 40 };
  const { menu, items } = await open(page, `&x=${at.x}&y=${at.y}&later`);
  const arrive = (count: number) =>
    page.evaluate(
      (count) =>
        void (window as unknown as { arrive(count: number): void }).arrive(
          count,
        ),
      count,
    );
  await arrive(8);
  await expect(items).toHaveCount(8);
  await expect.poll(async () => (await standing(page, at))?.out).toBe(0);
  await expect(menu).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("End");
  await arrive(3);
  await expect(items).toHaveCount(3);
  await expect(menu).toBeFocused();
  await expect.poll(async () => (await standing(page, at))?.out).toBe(0);
  // At the point again, not where the longer one had to begin
  await expect
    .poll(async () => (await standing(page, at))?.away)
    .toBeLessThanOrEqual(8);
});

test("in an element that clips and moves what is in it, it stands in the window all the same, and a press reaches it", async ({
  page,
}) => {
  const at = { x: 300, y: 200 };
  const { items } = await open(page, `&x=${at.x}&y=${at.y}&cut`);
  await expect
    .poll(() => standing(page, at))
    .toMatchObject({ out: 0, after: true });
  await expect
    .poll(async () => (await standing(page, at))?.away)
    .toBeLessThanOrEqual(8);
  await items.first().click({ timeout: 5000 });
  await closed(page, "chose Expand");
});

for (const key of ["Enter", "Space"]) {
  test(`${key} chooses the item, does nothing on a disabled one, and does not press the button that gets the focus back`, async ({
    page,
  }) => {
    const { items, opener, errors, violations } = await open(page);
    await page.keyboard.press("ArrowDown");
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press(key);
    await settle(page);
    await expect(items.nth(1)).toBeFocused();
    await expect(events(page)).toHaveText(["opened"]);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press(key);
    await closed(page, "chose Hide");
    await expect(opener).toBeFocused();
    await settle(page);
    await closed(page, "chose Hide");
    await expect.poll(violations).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const key of ["Tab", "Shift+Tab", "Escape"]) {
  test(`${key} closes it, and the focus is where it was`, async ({ page }) => {
    const { opener } = await open(page);
    await page.keyboard.press(key);
    await closed(page);
    await settle(page);
    await expect(opener).toBeFocused();
  });
}

test("a press on what takes no focus closes it, and the focus goes back", async ({
  page,
}) => {
  const { opener } = await open(page);
  await page.getByText("Text without a function").click();
  await closed(page);
  await settle(page);
  await expect(opener).toBeFocused();
});

test("a press into a field closes it, and the focus stays in the field", async ({
  page,
}) => {
  const { field } = await open(page);
  await field.click();
  await closed(page);
  await settle(page);
  await expect(field).toBeFocused();
});

test("a scroll of the window closes it and goes on, also where that takes the button out of view", async ({
  page,
}) => {
  const { opener } = await open(page);
  await page.evaluate(() => window.scrollTo(0, 300));
  await closed(page);
  await expect(opener).toBeFocused();
  await settle(page);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(300);
});

test("a resize of the window closes it", async ({ page }) => {
  const { opener } = await open(page);
  await page.setViewportSize({ width: 600, height: 400 });
  await closed(page);
  await expect(opener).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`in the ${colorScheme} colour scheme it reads well, its items are 24 px high, and axe finds no violation`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const { items, menu, violations } = await open(page);
    await expect.poll(violations).toEqual([]);
    await expect
      .poll(async () => (await items.nth(1).boundingBox())!.height)
      .toBeGreaterThanOrEqual(24);
    await expect.poll(async () => (await inked(menu)).ground).toBe(colorScheme);
    // The letters of the enabled one that has not the focus
    await expect
      .poll(async () => (await inked(items.nth(2))).standingOut)
      .toBeGreaterThan(20);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}

for (const forcedColors of ["none", "active"] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`with forced colours ${forcedColors} in the ${colorScheme} scheme, a disabled item and the one that has the focus are told from the others`, async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors, colorScheme });
      const { items } = await open(page);
      const look = async (index: number) =>
        (await items.nth(index).screenshot()).toString("base64");
      // The same words, disabled and not
      await expect(items.nth(1)).toHaveText("Hide");
      await expect(items.nth(2)).toHaveText("Hide");
      const plain = await look(2);
      await expect.poll(() => look(1)).not.toBe(plain);
      await page.keyboard.press("End");
      await expect(items.nth(2)).toBeFocused();
      await expect.poll(() => look(2)).not.toBe(plain);
      await page.keyboard.press("Home");
      await expect.poll(() => look(2)).toBe(plain);
    });
  }
}

test("its colours are the package's tokens", async ({ page }) => {
  const { menu, items } = await open(page);
  await page.evaluate(() => {
    const { style } = document.documentElement;
    style.setProperty("--skg-surface", "rgb(0, 0, 90)");
    style.setProperty("--skg-text", "rgb(255, 255, 200)");
  });
  await expect(menu).toHaveCSS("background-color", "rgb(0, 0, 90)");
  await expect(items.nth(2)).toHaveCSS("color", "rgb(255, 255, 200)");
});

test.describe("with a touch screen", () => {
  test.use({ hasTouch: true });

  test("a tap elsewhere closes it, and one on an item chooses it", async ({
    page,
  }) => {
    const { items, opener } = await open(page);
    await page.getByText("Text without a function").tap();
    await closed(page);
    await opener.press("Enter");
    await items.last().tap();
    await expect(parts(page).menu).toHaveCount(0);
    await expect(events(page).filter({ hasText: "chose" })).toHaveText([
      "chose Hide",
    ]);
  });
});
