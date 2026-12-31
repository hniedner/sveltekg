// While the view moves, all nodes and lines look as before: nothing of them is worked out again and handed to the
// graphics card anew. While it zooms that is done at a few steps alone (edge-look.ts). In a graph of thousands it takes
// longer than a frame may.
import { expect, test, type Page } from "@playwright/test";
import { drag } from "./page.ts";
import { drawingOf, namesAtRest, openProps } from "./props.ts";

type Counting = Window & { handed: Set<number> };

// Run in the page before it opens: notes the frames in which the graphics card is handed data of nodes or lines
function noteHanded() {
  const { prototype } = WebGL2RenderingContext;
  const own = Reflect.get(prototype, "texSubImage2D") as () => unknown;
  const handed = new Set<unknown>();
  Object.assign(window, { handed });
  Object.assign(prototype, {
    texSubImage2D(this: WebGL2RenderingContext, ...asks: unknown[]) {
      if (asks.some((ask) => ArrayBuffer.isView(ask)))
        handed.add(document.timeline.currentTime);
      return Reflect.apply(own, this, asks) as unknown;
    },
  });
}

// In how many frames that is while something is done, until the names are at rest again
async function framesOf(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => (window as unknown as Counting).handed.clear());
  await act();
  await namesAtRest(page);
  return page.evaluate(() => (window as unknown as Counting).handed.size);
}

test("a view that is moved has no node and no line worked out again, and one that is zoomed only at a step", async ({
  page,
}) => {
  await page.addInitScript(noteHanded);
  const errors = await openProps(
    page,
    "layout=hierarchy&shape=twoParents&size=300",
  );
  // Both were handed over for the first picture
  const all = page.evaluate(() => (window as unknown as Counting).handed.size);
  expect(await all).toBeGreaterThan(0);
  const move = () => drag(page, drawingOf(page), { x: 60, y: 40 });
  expect(await framesOf(page, move)).toBe(0);
  const zoom = () => page.mouse.wheel(0, -200);
  // From the whole graph the first one goes over more than one step
  await framesOf(page, zoom);
  // This one goes over one, on the way
  expect(await framesOf(page, zoom)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
