// Something comes into a list at the very moment at which the user presses an entry: what is chosen is what was pressed, or
// nothing, and never what has come to stand there.
import { expect, test, type Page } from "@playwright/test";

const LISTS: Record<string, (page: Page) => Promise<string>> = {
  menu: async (page) => {
    await page.getByRole("button", { name: "Menu" }).click();
    return "Rename";
  },
  search: async (page) => {
    await page.getByRole("combobox").fill("hea");
    return "Heart valve";
  },
  legend: () => Promise.resolve("organ"),
};

for (const [list, open] of Object.entries(LISTS))
  for (const moment of ["pointerdown", "mousedown", "pointerup", "mouseup"])
    test(`${list}: an entry that comes at ${moment} is not chosen in place of the one that is pressed`, async ({
      page,
    }) => {
      await page.goto(`/?case=changed-${moment}`);
      const pressed = await open(page);
      const entry = page.locator(
        `[role=menuitem], [role=option], [aria-pressed]`,
        { hasText: pressed },
      );
      const { x, y, width, height } = (await entry.boundingBox())!;
      await page.mouse.move(x + width / 2, y + height / 2);
      await page.mouse.down();
      // The page is drawn with what has come by then
      await page.evaluate(
        () =>
          new Promise((drawn) =>
            requestAnimationFrame(() => requestAnimationFrame(drawn)),
          ),
      );
      await page.mouse.up();
      await expect(page.locator("output")).toHaveText(
        new RegExp(`^changed: (${pressed})?$`),
      );
    });

// As a browser sends it: the click of a tap goes to what is under the finger when it is lifted, whatever it came down on
for (const [list, open] of Object.entries(LISTS))
  test(`${list}: what comes under a finger before it is lifted is not chosen`, async ({
    page,
  }) => {
    await page.goto("/?case=changed-pointerdown");
    const pressed = await open(page);
    const entry = page.locator(
      `[role=menuitem], [role=option], [aria-pressed]`,
      { hasText: pressed },
    );
    const { x, y, width, height } = (await entry.boundingBox())!;
    const under = await page.evaluate(
      async ([clientX, clientY]) => {
        const how = { clientX, clientY, bubbles: true, cancelable: true };
        const send = (type: string) => {
          const to = document.elementFromPoint(clientX, clientY)!;
          const finger = { ...how, pointerType: "touch", detail: 1 };
          to.dispatchEvent(new PointerEvent(type, finger));
          return to.textContent;
        };
        send("pointerdown");
        await new Promise((drawn) =>
          requestAnimationFrame(() => requestAnimationFrame(drawn)),
        );
        send("pointerup");
        return send("click");
      },
      [x + width / 2, y + height / 2],
    );
    expect(under).toContain("New");
    await expect(page.locator("output")).toHaveText("changed:");
  });

test("menu: Enter chooses the item that has the focus, also when others have come before it", async ({
  page,
}) => {
  await page.goto("/?case=changed-keydown");
  await page.getByRole("button", { name: "Menu" }).click();
  // The first key changes the items, among which the focus then goes on
  await page.keyboard.press("End");
  await expect(page.getByRole("menuitem")).toHaveCount(3);
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("output")).toHaveText("changed: Rename");
});

// The text of a graph whose entries go by themselves
async function goneText(page: Page) {
  await page.goto("/?case=gone");
  const graph = page.getByRole("group", { name: "Gone", exact: true });
  await graph.getByText(/^Graph as text/).click();
  return graph;
}

async function pressBoth(page: Page) {
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
}

test("text: Enter and Space run nothing after the node whose button had the focus has gone", async ({
  page,
}) => {
  const graph = await goneText(page);
  const entries = graph.locator(".skg-item");
  await graph
    .getByRole("button", { name: "Lung", exact: true })
    .first()
    .focus();
  await page.keyboard.press("F2");
  await expect(entries).toHaveCount(2);
  // The entry that has taken its place, not a button in it
  await expect(entries.nth(1)).toBeFocused();
  await pressBoth(page);
  await expect(page.locator("output")).toHaveText("heard:");
  await expect(entries).toHaveCount(2);
});

test("text: Enter and Space run nothing after the edge of the focused link has gone", async ({
  page,
}) => {
  const graph = await goneText(page);
  const entry = graph.locator(".skg-item").first();
  await entry.getByRole("button", { name: "Chest", exact: true }).focus();
  await page.keyboard.press("F4");
  await expect(
    graph.getByText("Graph as text: 3 nodes, 0 edges"),
  ).toBeVisible();
  await expect(entry).toBeFocused();
  await pressBoth(page);
  await expect(page.locator("output")).toHaveText("heard:");
  await expect(entry).toBeVisible();
});

test("search: Enter chooses nothing after the only match has been replaced", async ({
  page,
}) => {
  await page.goto("/?case=gone");
  const field = page.getByRole("combobox");
  await field.fill("hea");
  await expect(page.getByRole("option")).toHaveText("Heart valve");
  await page.keyboard.press("F2");
  await expect(page.getByRole("option")).toHaveText("Heart sound");
  await page.keyboard.press("Enter");
  // The next input is asked anew, and its only match is chosen: nothing came between
  await field.fill("heart s");
  await page.keyboard.press("Enter");
  await expect(page.locator("output")).toHaveText("heard: Heart sound");
});
