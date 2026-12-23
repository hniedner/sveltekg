// How the legend's entries look, on the page of legend.spec.ts
import { expect, test, type Page } from "@playwright/test";

async function open(page: Page) {
  await page.goto("/?case=legend");
  const legend = page.getByRole("group", { name: "Legend", exact: true });
  await expect(legend.getByRole("button")).toHaveCount(8);
  // The graph is drawn, and what is wrong with its data is known
  const drawing = page.getByRole("img", { name: /^Types: / });
  await expect(drawing.locator("canvas").first()).toBeAttached();
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  return { legend };
}

test("each entry's text stands clear of its sample, beside its middle", async ({
  page,
}) => {
  const { legend } = await open(page);
  await expect
    .poll(() =>
      legend.getByRole("button").evaluateAll(
        (entries) =>
          entries.filter((one) => {
            const sample = one.querySelector("svg")!.getBoundingClientRect();
            const range = document.createRange();
            range.setStartAfter(one.querySelector("svg")!);
            range.setEndAfter(one.lastChild!);
            const text = range.getBoundingClientRect();
            const middle = (box: DOMRect) => box.top + box.height / 2;
            return (
              text.left - sample.right < 4 ||
              Math.abs(middle(text) - middle(sample)) > 3
            );
          }).length,
      ),
    )
    .toBe(0);
});

test("the entry of a hidden type is struck through, and no other", async ({
  page,
}) => {
  const { legend } = await open(page);
  const struck = () =>
    legend
      .getByRole("button")
      .evaluateAll((entries) =>
        entries
          .filter(
            (one) =>
              getComputedStyle(one).textDecorationLine === "line-through",
          )
          .map((one) => one.textContent.trim()),
      );
  await expect.poll(struck).toEqual([]);
  await legend.getByRole("button", { name: "Region" }).click();
  await expect.poll(struck).toEqual(["Region"]);
});

// The site is a production build, and this page's vessels have a colour that cannot be read
test("a production build says nothing in the console of data that are not drawn as given", async ({
  page,
}) => {
  const said: string[] = [];
  page.on("console", (message) => said.push(message.text()));
  await open(page);
  await expect
    .poll(() => said.filter((text) => text.includes("SvelteKG")))
    .toEqual([]);
});
