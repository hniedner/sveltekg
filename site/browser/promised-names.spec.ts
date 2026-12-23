// What the names promise, as a browser writes them in its own fonts: on made-up graphs, in drawings of three sizes, none
// lies on another name or on a dot; whole, none lies under a button or the map, or runs beyond the edge; and those that show stay
// while the view comes closer.
import { expect, test, type Page } from "@playwright/test";
import {
  dotsUnder,
  drawingOf,
  namesAtRest,
  onEachOther,
  openProps,
  overlap,
  type Name,
} from "./props.ts";

const CASES = [
  "shape=centred&size=30&view=wide",
  "shape=wide&size=99&view=wide",
  "shape=centred&size=48&view=narrow",
  "shape=wide&size=48&view=middle",
  "shape=twoParents&size=99&view=wide",
  "shape=deep&size=48&view=narrow",
  "shape=dense&size=30&view=middle",
  "shape=wide&size=30&view=narrow&layout=grid",
  "shape=centred&size=48&view=middle&layout=concentric",
];
// With the overview map over a corner, under which names would stand. Whole only: closer up a name may run under it,
// and the map's own dots would read as dots under the name
const MAPPED = [
  "shape=wide&size=99&view=middle&map",
  // Arranged out of sight, as motion is not wanted: what is seen first is the end of that
  "shape=dense&size=99&view=middle&map",
  "shape=dense&size=99&view=narrow&map",
];

// The names that lie under a button or the overview map, and those that run beyond the edge of the drawing
async function outOfPlace(page: Page, names: readonly Name[]) {
  const drawing = (await drawingOf(page).boundingBox())!;
  const view = page.getByRole("group", { name: "View" });
  const buttons = await view.getByRole("button").all();
  const map = await page
    .getByRole("img", { name: "Overview of the graph" })
    .all();
  const boxes = await Promise.all(
    [...buttons, ...map].map((one) => one.boundingBox()),
  );
  const covers = boxes.map((box) => ({
    ...box!,
    x: box!.x - drawing.x,
    y: box!.y - drawing.y,
  }));
  expect(covers).not.toHaveLength(0);
  const isBeyond = ({ x, y, width, height }: Name) =>
    x < 0 || y < 0 || x + width > drawing.width || y + height > drawing.height;
  return names
    .filter((name) => isBeyond(name) || covers.some((it) => overlap(name, it)))
    .map(({ text }) => text);
}

for (const query of [...CASES, ...MAPPED])
  test(`whole, no name is on a name, a dot, a button or the map, or beyond the edge: ${query}`, async ({
    page,
  }) => {
    const errors = await openProps(page, query);
    const names = await namesAtRest(page);
    expect(names.length).toBeGreaterThan(2);
    expect(onEachOther(names)).toEqual([]);
    expect((await dotsUnder(page, names)).map(({ text }) => text)).toEqual([]);
    expect(await outOfPlace(page, names)).toEqual([]);
    expect(errors).toEqual([]);
  });

const bare = (text: string) => text.replace(/\s|…/g, "");

// The names that showed and that would still be well inside the view, `by` times as close about its middle, but are
// not written now, in full or cut as before
async function gone(page: Page, before: readonly Name[], by: number) {
  const now = await namesAtRest(page);
  const { width, height } = (await drawingOf(page).boundingBox())!;
  // A name keeps its distance from its node, which does not grow with the zoom
  const FREE = 90;
  const isInside = (at: number, long: number) => at > FREE && at < long - FREE;
  return before
    .filter((name) => {
      const x = width / 2 + (name.x + name.width / 2 - width / 2) * by;
      const y = height / 2 + (name.y + name.height / 2 - height / 2) * by;
      return isInside(x, width) && isInside(y, height);
    })
    .filter(
      ({ text }) => !now.some((one) => bare(one.text).startsWith(bare(text))),
    )
    .map(({ text }) => text);
}

for (const query of CASES)
  test(`while the view comes closer the names that show stay, and none lies on a name or a dot: ${query}`, async ({
    page,
  }) => {
    await openProps(page, query);
    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    let before = await namesAtRest(page);
    let compared = 0;
    for (let step = 1; step <= 4; step += 1) {
      await zoomIn.click();
      // By which the button brings the view closer
      expect(await gone(page, before, 1.5)).toEqual([]);
      compared += before.length;
      before = await namesAtRest(page);
      expect(onEachOther(before)).toEqual([]);
      expect((await dotsUnder(page, before)).map(({ text }) => text)).toEqual(
        [],
      );
    }
    expect(compared).toBeGreaterThan(8);
  });
