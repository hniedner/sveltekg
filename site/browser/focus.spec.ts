// The focus is not lost when what holds it goes: browsers differ in what a removal does to it. Every case of it is
// src/lib/GraphView-focus.test.ts
import { expect, test, type Page } from "@playwright/test";
import { watch } from "./page.ts";

async function opened(page: Page, query: string) {
  const seen = watch(page);
  await page.goto(`/?case=${query}`);
  const graph = page.getByRole("group", { name: "Focus", exact: true });
  await expect(graph.getByRole("img")).toHaveAttribute("aria-busy", "false");
  return { ...seen, graph, summary: graph.getByText(/^Graph as text/) };
}

test("in the text, when the node whose name has the focus is removed, the focus goes to the next entry", async ({
  page,
}) => {
  const { graph, summary, errors } = await opened(page, "focus");
  await summary.click();
  const name = (of: string) =>
    graph.getByRole("listitem").getByRole("button", { name: of, exact: true });
  await name("Lung").press("Enter");
  await expect(name("Lung")).toHaveCount(0);
  // The entry itself, not its button, which the next Enter would press
  await expect(
    graph.getByRole("listitem").filter({ hasText: "Chest" }),
  ).toBeFocused();
  expect(errors).toEqual([]);
});

// The button over the current node, which is the selected one
async function pressCurrent(page: Page) {
  const current = page
    .getByRole("application", { name: "Focus" })
    .getByRole("button", { name: "Heart" });
  await current.press("Space");
  await expect(current).toHaveCount(0);
}

test("when the graph is emptied under the focus in the drawing, the focus goes to what is shown in its place", async ({
  page,
}) => {
  const { graph, errors } = await opened(page, "focus-empty");
  await pressCurrent(page);
  await expect(graph.getByText("No graph to show")).toBeVisible();
  // The message itself, or what holds it: in any case within the graph
  const focused = page.locator(":focus");
  await expect(focused).toContainText("No graph to show");
  await expect(graph.locator(":focus").or(graph.and(focused))).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("when all nodes are hidden under the focus in the drawing, the focus goes to the view", async ({
  page,
}) => {
  const { graph, errors } = await opened(page, "focus-hide");
  await pressCurrent(page);
  await expect(graph).toBeFocused();
  expect(errors).toEqual([]);
});
