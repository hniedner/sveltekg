// Where the browser gives WebGL2 only in software: what the graph says of it, and what the question leaves behind. How the
// graph then moves is in the specs of what moves (STILL and MOTION in page.ts).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { look, watch, withSoftwareWebGL2 } from "./page.ts";

function parts(page: Page, label: string) {
  const graph = page.getByRole("group", { name: label, exact: true });
  return {
    graph,
    drawing: graph.getByRole("img"),
    // By the class that an application styles it by: where there is to be none, its words say nothing
    notices: graph.locator("p.skg-notice"),
  };
}

const isDrawn = (page: Page, label: string) =>
  expect
    .poll(() => look(parts(page, label).drawing))
    .toMatchObject({ anywhere: true });

test("in software a sentence beside the drawing says that the graph is drawn without animation, and the names and the text stay", async ({
  page,
}) => {
  const { errors, violations } = watch(page);
  await withSoftwareWebGL2(page);
  await page.goto("/");
  const { graph, drawing, notices } = parts(page, "Anatomy sample");
  await expect(notices).toHaveText(/without animation/i);
  await expect(notices).toBeVisible();
  // Not over the drawing, nor under it, but for the rounding of Firefox
  await expect
    .poll(async () => {
      const over = (await drawing.boundingBox())!;
      const box = (await notices.boundingBox())!;
      return (
        box.y + box.height < over.y + 1 || box.y > over.y + over.height - 1
      );
    })
    .toBe(true);
  await expect(drawing).toHaveAccessibleName(
    "Anatomy sample: 3 nodes, 2 edges",
  );
  await expect(
    graph.getByText("Graph as text: 3 nodes, 2 edges", { exact: true }),
  ).toBeVisible();
  // The text is still closed
  await expect(graph.getByRole("listitem")).toHaveCount(0);
  await expect.poll(violations).toEqual([]);
  await isDrawn(page, "Anatomy sample");
  expect(errors).toEqual([]);
});

test("with a graphics card there is no such sentence", async ({ page }) => {
  await page.goto("/");
  await isDrawn(page, "Anatomy sample");
  await expect(parts(page, "Anatomy sample").notices).toHaveCount(0);
});

test("in software the sentence is the application's", async ({ page }) => {
  await withSoftwareWebGL2(page);
  await page.goto("/?case=controls");
  await expect(parts(page, "Controls").notices).toHaveText(
    "Drawn plainly here",
  );
});

test("in software an application that gives an empty sentence has no paragraph", async ({
  page,
}) => {
  await withSoftwareWebGL2(page);
  await page.goto("/?case=controls-quiet");
  await isDrawn(page, "Controls");
  await expect(parts(page, "Controls").notices).toHaveCount(0);
});

test("in software the sentence gives way to the notice of a drawing taken away, and comes back with the drawing", async ({
  page,
}) => {
  await withSoftwareWebGL2(page);
  await page.goto("/?case=single");
  const { drawing, notices } = parts(page, "Single node");
  await expect(notices).toHaveText(/without animation/i);
  await isDrawn(page, "Single node");
  const extension = await drawing
    .locator("canvas")
    .first()
    .evaluateHandle((canvas: HTMLCanvasElement) =>
      canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!,
    );
  await extension.evaluate((it) => it.loseContext());
  await expect(notices).toHaveText([/^The browser has stopped/]);
  await extension.evaluate((it) => it.restoreContext());
  await expect(notices).toHaveText([/without animation/i]);
});

for (const colorScheme of ["light", "dark"] as const)
  test(`in the ${colorScheme} colour scheme axe finds no violation on the page with the sentence`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await withSoftwareWebGL2(page);
    await page.goto("/");
    await expect(parts(page, "Anatomy sample").notices).toHaveText(
      /without animation/i,
    );
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

// Run in the page before it opens: keeps each WebGL2 context that the page is given
function keepContexts() {
  const taken: WebGL2RenderingContext[] = [];
  Object.assign(window, { taken });
  const { prototype } = HTMLCanvasElement;
  const given = Reflect.get(prototype, "getContext");
  prototype.getContext = function (
    this: HTMLCanvasElement,
    ...asks: unknown[]
  ) {
    const context: unknown = Reflect.apply(given, this, asks);
    if (context instanceof WebGL2RenderingContext) taken.push(context);
    return context;
  } as typeof prototype.getContext;
}

for (const [where, prepare] of [
  ["with a graphics card", undefined],
  ["in software", withSoftwareWebGL2],
] as const)
  test(`${where}, each context that was taken to ask about WebGL2 is given back`, async ({
    page,
  }) => {
    await prepare?.(page);
    await page.addInitScript(keepContexts);
    await page.goto("/?case=single");
    await isDrawn(page, "Single node");
    // Those of the drawing are in the page; a question's canvas is not
    await expect
      .poll(() =>
        page.evaluate(() => {
          const { taken } = window as unknown as {
            taken: WebGL2RenderingContext[];
          };
          const asked = taken.filter(
            ({ canvas }) => !(canvas as HTMLCanvasElement).isConnected,
          );
          return {
            asked: asked.length > 0,
            kept: asked.filter((gl) => !gl.isContextLost()).length,
          };
        }),
      )
      .toEqual({ asked: true, kept: 0 });
  });
