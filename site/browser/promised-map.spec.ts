// The overview map holds the graph and what is in view together, and its frame is always whole: five made-up nodes, each
// pure blue, as they are seen in the drawing and on the map.
import { expect, test, type Page } from "@playwright/test";
import { drag, pixels, type Pixels } from "./page.ts";
import { drawingOf, openProps } from "./props.ts";

// The middles of the blue dots of a picture
function dots({ width, height, data }: Pixels) {
  const blue = new Set<number>();
  for (let i = 0; i < width * height; i += 1)
    if (data[4 * i] < 90 && data[4 * i + 1] < 90 && data[4 * i + 2] > 180)
      blue.add(i);
  const found: { x: number; y: number }[] = [];
  for (const start of blue) {
    const blob = [start];
    blue.delete(start);
    // Grows while it is walked
    for (const at of blob)
      for (const next of [at - 1, at + 1, at - width, at + width])
        if (blue.delete(next)) blob.push(next);
    const mean = (of: (at: number) => number) =>
      blob.reduce((sum, at) => sum + of(at), 0) / blob.length;
    found.push({
      x: mean((at) => at % width),
      y: mean((at) => Math.floor(at / width)),
    });
  }
  return found;
}

const map = (page: Page) =>
  page.getByRole("img", { name: "Overview of the graph" });

// What the map shows of the frame and of the nodes, against the nodes that the drawing shows
async function seen(page: Page) {
  const outer = (await map(page).boundingBox())!;
  // No role tells the frame from the rest of the map
  const line = map(page).locator(".skg-minimap-frame");
  const frame = (await line.boundingBox())!;
  // The map lies over a corner of the drawing
  const behind = (await drawingOf(page).boundingBox())!;
  const drawn = dots(await pixels(drawingOf(page))).filter(
    ({ x, y }) => x < outer.x - behind.x || y < outer.y - behind.y,
  );
  // Without its line, which may lie over a dot and cut it in two
  const show = (visibility: string) =>
    line.evaluate(
      (it: HTMLElement, to) => it.style.setProperty("visibility", to),
      visibility,
    );
  await show("hidden");
  const small = dots(await pixels(map(page)));
  await show("");
  const [left, top] = [frame.x - outer.x, frame.y - outer.y];
  const inFrame = small.filter(
    ({ x, y }) =>
      x >= left &&
      x <= left + frame.width &&
      y >= top &&
      y <= top + frame.height,
  );
  const isWhole =
    frame.x >= outer.x &&
    frame.y >= outer.y &&
    frame.x + frame.width <= outer.x + outer.width &&
    frame.y + frame.height <= outer.y + outer.height;
  return {
    isWhole,
    onMap: small.length,
    isInFrameWhatIsSeen: inFrame.length === drawn.length,
    drawn: drawn.length,
    // Far away the dots of the map run into each other, and can only be told to be in the frame or not
    isAllInFrame: small.length > 0 && inFrame.length === small.length,
  };
}

const ALL = {
  isWhole: true,
  onMap: 5,
  isInFrameWhatIsSeen: true,
  drawn: 5,
  isAllInFrame: true,
};

const whole = async (page: Page) => {
  await openProps(page, "shape=centred&size=5&view=wide&map");
  await expect.poll(() => seen(page)).toEqual(ALL);
};

test("where the view goes beyond the graph the map holds both, and its frame is whole", async ({
  page,
}) => {
  await whole(page);
  for (const name of ["Zoom out", "Zoom out", "Zoom out"])
    await page.getByRole("button", { name }).click();
  await expect
    .poll(async () => {
      const { isWhole, isAllInFrame, drawn } = await seen(page);
      return { isWhole, isAllInFrame, drawn };
    })
    .toEqual({ isWhole: true, isAllInFrame: true, drawn: 5 });
});

// The hand rests longer than the drawing library waits for another movement
const rest = (page: Page) => () =>
  page.evaluate(async () => {
    const from = performance.now();
    while (performance.now() - from < 250)
      await new Promise((done) => requestAnimationFrame(done));
  });

// So far that no node is at the edge of the view, where it is seen in part
for (const [way, x, y, left] of [
  ["right", 700, 0, 1],
  ["left", -700, 0, 1],
  ["down", 0, 340, 2],
  ["up", 0, -380, 3],
] as const)
  test(`where the graph is dragged partly out of view, to the ${way}, the map holds both and its frame is whole`, async ({
    page,
  }) => {
    await whole(page);
    await drag(
      page,
      drawingOf(page),
      { x, y },
      { x: x < 0 ? 1000 : 300, y: y < 0 ? 600 : 200 },
      rest(page),
    );
    await expect
      .poll(async () => {
        const { isWhole, onMap, isInFrameWhatIsSeen, drawn } = await seen(page);
        return { isWhole, onMap, isInFrameWhatIsSeen, drawn };
      })
      .toEqual({
        isWhole: true,
        onMap: 5,
        isInFrameWhatIsSeen: true,
        drawn: left,
      });
  });
