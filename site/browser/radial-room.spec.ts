// What the guide says of the height that `radial` needs for its names, in the browser's own fonts.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { hearNames, linesOf } from "./names-written.ts";

// The page's policy allows no style of the test's own but by script
const give = (page: Page, letters: number, height: number) =>
  page.evaluate(
    ([letters, height]) => {
      const { style } = document.querySelector("main")!;
      style.setProperty("font-size", `${letters}px`);
      style.setProperty("--skg-height", `${height}px`);
      style.setProperty("width", "800px");
    },
    [letters, height],
  );

// By what each name alone has: one may stand on two lines
const written = async (page: Page) =>
  (await linesOf(page)).filter((line) => /\d|Middle/.test(line)).length;

test("the height that the guide names for radial has every name written, and smaller letters need less", async ({
  page,
}) => {
  const guide = readFileSync("docs/guide.md", "utf8").replace(/\s+/g, " ");
  expect(guide.match(/With letters of 16 pixels[^.]*\./)?.[0]).toBe(
    "With letters of 16 pixels allow 80 pixels and 7 more for each neighbour, so 360 for 40 of them, and with letters of 12 pixels 80 and 6 more for each, so 320.",
  );
  await page.addInitScript(hearNames);
  await page.goto("/?case=radial-room");
  const drawing = page.getByRole("img", { name: /^Room: / });
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  await give(page, 16, 360);
  await expect.poll(() => written(page)).toBe(43);
  await give(page, 16, 300);
  await expect.poll(() => written(page)).toBeLessThan(33);
  await give(page, 12, 320);
  await expect.poll(() => written(page)).toBe(43);
});

for (const relations of [2, 4, 10])
  test(`with ${relations} relations the longer column needs twice as much for each name and each further relation`, async ({
    page,
  }) => {
    const guide = readFileSync("docs/guide.md", "utf8").replace(/\s+/g, " ");
    expect(guide).toContain(
      "allow 80 pixels and twice as much for each name and each further relation in the longer one.",
    );
    await page.addInitScript(hearNames);
    await page.goto(`/?case=radial-room-mixed-${relations}`);
    const drawing = page.getByRole("img", { name: /^Room: / });
    await expect(drawing).toHaveAttribute("aria-busy", "false");
    // Thirty of the forty stand at one side
    await give(page, 16, 80 + 14 * (30 + relations - 1));
    await expect.poll(() => written(page)).toBe(43);
    // What is enough for the forty where they are all related in the same way
    await give(page, 16, 360);
    await expect.poll(() => written(page)).toBeLessThan(43);
  });
