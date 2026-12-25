// Two graphs on a page, of the very same data: what one shows, hides and tells stays its own.
import { expect, test } from "@playwright/test";
import { atRest, like, picture, watch, type Rgb } from "./page.ts";

const RED: Rgb = [208, 0, 0];
const BLUE: Rgb = [0, 0, 208];
const GRAPHS = [
  { name: "First", own: RED, other: BLUE, names: ["Heart", "Aorta"] },
  { name: "Second", own: BLUE, other: RED, names: ["Aorta", "Valve"] },
] as const;

test("two graphs of the same data have each their own colours, hidden nodes, map, text, search and issues", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.goto("/?case=two");
  for (const { name, own, other, names } of GRAPHS) {
    const part = page.getByRole("region", { name });
    const drawing = part.getByRole("img", { name: `${name}: 2 nodes, 1 edge` });
    const map = part.getByRole("img", { name: "Overview of the graph" });
    for (const shown of [drawing, map]) {
      await expect
        .poll(async () => (await picture(shown)).find(like(own)).count)
        .toBeGreaterThan(10);
      await atRest(
        page,
        async () => (await picture(shown)).find(like(own)).count,
      );
      expect((await picture(shown)).find(like(other)).count).toBe(0);
    }
    await part.getByText(/^Graph as text: /).click();
    await expect(part.locator(".skg-item")).toHaveText(
      names.map((label) => new RegExp(`^\\s*${label}`)),
    );
    await part.getByRole("combobox").fill("a");
    await expect(part.getByRole("option")).toHaveCount(2);
    await expect(part.getByRole("option", { name: names[0] })).toBeVisible();
    await expect(part.getByRole("option", { name: names[1] })).toBeVisible();
  }
  await expect(
    page.getByRole("list", { name: "Issues" }).getByRole("listitem"),
  ).toHaveText(["First: duplicate-node", "Second: duplicate-node"]);
  expect(errors).toEqual([]);
});
