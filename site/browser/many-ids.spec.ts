// The time a graph takes by the kind of its ids: an engine may find the text of a whole number by another rule than a word
import { expect, test, type Page } from "@playwright/test";
import { watch } from "./page.ts";

// From the press of the button until the graph is drawn, in the page's own time
const timeOf = (page: Page, kind: string) =>
  page.evaluate(async (kind) => {
    const press = (name: string) =>
      [...document.querySelectorAll("button")]
        .find(({ textContent }) => textContent === name)!
        .click();
    const until = async (isSo: () => boolean) => {
      while (!isSo()) await new Promise((next) => setTimeout(next, 5));
    };
    const drawing = () => document.querySelector(".skg-drawing[aria-label]");
    press("None");
    await until(() => !drawing());
    const start = performance.now();
    press(kind);
    await until(() => drawing()?.getAttribute("aria-busy") === "false");
    return performance.now() - start;
  }, kind);

test("30,000 nodes whose ids are texts of whole numbers are drawn about as fast as those with words", async ({
  page,
}) => {
  // Five large graphs, on a machine without a graphics card too; where it fails it is to say so in figures
  test.setTimeout(180_000);
  const { errors } = watch(page);
  await page.goto("/?case=many-ids");
  const times: Record<string, number[]> = { Digits: [], Words: [] };
  // The first graph of a page also loads the drawing's library, and another program may hold one of them up
  await timeOf(page, "Words");
  for (let round = 0; round < 2; round += 1)
    for (const kind of Object.keys(times))
      times[kind].push(await timeOf(page, kind));
  const [digits, words] = Object.values(times).map((all) => Math.min(...all));
  test.info().annotations.push({
    type: "milliseconds",
    description: `digits ${Math.round(digits)}, words ${Math.round(words)}`,
  });
  expect(digits).toBeLessThan(2 * words);
  expect(errors).toEqual([]);
});
