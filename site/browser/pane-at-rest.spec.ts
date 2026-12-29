// The guide's pane that lays its graph out anew once its size has come to rest: every name is there again, whatever has
// changed the size, in the browser's own fonts.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { codeOf, edit } from "../../test/doc-blocks.ts";
import { KEYS } from "../../test/doc-fragments.ts";
import { hearNames, linesOf } from "./names-written.ts";

const ALL = 32;

// Each name begins with a number of its own, which is there also where the name is cut or on several lines
const written = async (page: Page) =>
  (await linesOf(page)).filter((line) => /^\W*\d+ /.test(line)).length;

const drawing = (page: Page) => page.getByRole("img", { name: /^Anatomy: / });
const heightOf = async (page: Page) =>
  (await drawing(page).boundingBox())!.height;

// The page's policy allows no style of the test's own but by script
const pane = (page: Page, height: number) =>
  page.evaluate(
    (height) =>
      document
        .querySelector<HTMLElement>("main")!
        .style.setProperty("--pane", `${height}px`),
    height,
  );

async function visit(page: Page) {
  expect(readFileSync("site/src/PaneAtRest.svelte", "utf8")).toBe(
    // The linter does not see the type of a component
    edit(
      codeOf(KEYS.paneAtRest),
      "$state<GraphView>()",
      "$state<{ relayout(): void }>()",
    ),
  );
  await page.addInitScript(hearNames);
  await page.goto("/?case=at-rest");
  await expect(drawing(page)).toHaveAttribute("aria-busy", "false");
  await expect.poll(() => written(page)).toBe(ALL);
}

// Until its names are the same for longer than the example waits
const REST = 700;
const settled = async (page: Page) => {
  let [last, since] = ["", Date.now()];
  await expect
    .poll(async () => {
      const now = (await linesOf(page)).join();
      if (now !== last) [last, since] = [now, Date.now()];
      return Date.now() - since;
    })
    .toBeGreaterThan(REST);
};

const CHANGES: [string, (page: Page, isSmall: boolean) => Promise<unknown>][] =
  [
    [
      "the window is narrow for a while",
      (page, isSmall) =>
        page.setViewportSize({ width: isSmall ? 340 : 1280, height: 720 }),
    ],
    [
      "a divider makes the pane low for a while",
      async (page, isSmall) => {
        const [from, to] = isSmall ? [440, 230] : [230, 440];
        for (let step = 1; step <= 8; step += 1)
          await pane(page, from + ((to - from) * step) / 8);
      },
    ],
    [
      "the graph as text is open for a while in a pane of a fixed height",
      (page) => page.getByText(/^Graph as text/).click(),
    ],
  ];

for (const [name, change] of CHANGES)
  test(`${name}: at rest again, every name is there again`, async ({
    page,
  }) => {
    await visit(page);
    const before = await drawing(page).boundingBox();
    await change(page, true);
    await expect
      .poll(async () => {
        const now = (await drawing(page).boundingBox())!;
        return now.width < before!.width || now.height < before!.height;
      })
      .toBe(true);
    await settled(page);
    expect(await written(page)).toBeLessThan(ALL);
    await change(page, false);
    await expect.poll(() => heightOf(page)).toBe(before!.height);
    await settled(page);
    expect(await written(page)).toBe(ALL);
  });
