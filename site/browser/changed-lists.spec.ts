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
