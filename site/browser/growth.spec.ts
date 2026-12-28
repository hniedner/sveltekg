// A graph that grows or shrinks, as it is drawn: what stays, what glides and what the pointer holds. For the glides the
// page's time stands still once paused, so a glide goes only as far as a test lets it.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  STILL,
  atRest,
  drag,
  spots as spotsOf,
  watch,
  type Rgb,
  type Spot,
} from "./page.ts";

// The child is the node that is expanded; added and lone are its new children
const COLOURS = {
  child: [208, 0, 0],
  parent: [0, 0, 208],
  top: [0, 160, 0],
  fourth: [208, 0, 208],
  added: [0, 160, 160],
  lone: [128, 96, 64],
} satisfies Record<string, Rgb>;

type Id = keyof typeof COLOURS;

const FIRST: Id[] = ["child", "parent", "top", "fourth"];
const ALL: Id[] = [...FIRST, "added", "lone"];

const spots = (drawing: Locator, ids: Id[] = FIRST) =>
  spotsOf(drawing, COLOURS, ids);

const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

// The first picture alone can take five seconds on a loaded machine
const SLOW = { timeout: 15_000 };

// The view is the user's, who has moved it a little: one that shows the whole graph would go on doing so
// (keep-whole.spec.ts)
async function open(page: Page) {
  const { errors } = watch(page);
  await page.clock.install();
  // Which all pages of a test share: another one may have paused it
  await page.clock.resume();
  await page.goto("/?case=layout-expand");
  const drawing = page.getByRole("img", { name: /^Layouts: / });
  await expect
    .poll(async () => Object.keys(await spots(drawing)), SLOW)
    .toEqual(FIRST);
  // The size of the drawing is at rest by then, after which the graph is no longer laid out for it
  await page.clock.runFor(1000);
  const whole = (await atRest(page, () => spots(drawing))) as Record<Id, Spot>;
  await drag(page, drawing, { x: 12, y: 0 });
  await page.mouse.move(0, 0);
  await expect
    .poll(() => fromNow(drawing, "child", whole.child))
    .toBeGreaterThan(8);
  await atRest(page, () => spots(drawing));
  await page.clock.pauseAt(Date.now() + 60_000);
  const before = (await spots(drawing)) as Record<Id, Spot>;
  return { drawing, errors, before };
}

async function press(page: Page, name: string, nodes: number) {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(
    page.getByRole("img", { name: /^Layouts: / }),
  ).toHaveAccessibleName(new RegExp(`^Layouts: ${nodes} nodes`));
}

// Where the nodes are drawn now
const drawn = async (drawing: Locator, ids = FIRST) =>
  (await spots(drawing, ids)) as Record<Id, Spot>;

// The nodes of `wanted` that are not within 3 px of where they are expected
const off = (
  found: Partial<Record<Id, Spot>>,
  wanted: Partial<Record<Id, Spot>>,
) =>
  (Object.keys(wanted) as Id[]).filter(
    (id) => !found[id] || apart(found[id], wanted[id]!) > 3,
  );

const offNow = async (drawing: Locator, wanted: Partial<Record<Id, Spot>>) =>
  off(await spots(drawing, Object.keys(wanted) as Id[]), wanted);

// How far a node is from a spot; not a number while it is not in view
const fromNow = async (drawing: Locator, id: Id, spot: Spot) => {
  const found = (await spots(drawing, [id]))[id];
  return found ? apart(found, spot) : Number.NaN;
};

test("an expanded node stays at its pixels while the hierarchy is laid out again around it", async ({
  page,
}) => {
  const { drawing, errors, before } = await open(page);
  await press(page, "Expand", 19);
  // On the way, and at the end
  await page.clock.runFor(200);
  await expect.poll(() => offNow(drawing, { child: before.child })).toEqual([]);
  await page.clock.runFor(2000);
  // Its new children take room beside it, so its parent's parent and that one's other side make way
  await expect
    .poll(async () => {
      const now = await spots(drawing, ALL);
      return {
        stayed: off(now, { child: before.child }),
        movedAside: before.parent.x - (now.parent?.x ?? before.parent.x) > 20,
        below: ["added", "lone"].map(
          (id) => (now[id as Id]?.y ?? 0) > before.child.y + 20,
        ),
      };
    })
    .toEqual({ stayed: [], movedAside: true, below: [true, true] });
  await expect(page.getByText(/arrang/i)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("what an expansion moves glides there within about half a second, the new nodes from where the expanded one stands", async ({
  page,
}) => {
  const { drawing, errors, before } = await open(page);
  await press(page, "Expand", 19);
  await page.clock.runFor(200);
  // On the way: no longer where it was
  await expect
    .poll(() => fromNow(drawing, "parent", before.parent))
    .toBeGreaterThan(5);
  await expect
    .poll(async () => Object.keys(await spots(drawing, ALL)))
    .toEqual(ALL);
  const mid = await drawn(drawing, ALL);
  await page.clock.runFor(500);
  await expect
    .poll(async () => Object.keys(await spots(drawing, ALL)))
    .toEqual(ALL);
  const arrived = await drawn(drawing, ALL);
  await page.clock.runFor(2000);
  await expect.poll(() => offNow(drawing, arrived)).toEqual([]);
  // Not yet where it was going, half a second after the change
  await expect
    .poll(() => fromNow(drawing, "parent", mid.parent))
    .toBeGreaterThan(5);
  // A new node had by then gone only part of the way from the expanded one
  await expect
    .poll(() => fromNow(drawing, "added", before.child))
    .toBeGreaterThan(apart(mid.added, before.child) / 0.8);
  expect(errors).toEqual([]);
});

for (const [why, prepare] of STILL)
  test(`with ${why} everything is at its new place at once`, async ({
    page,
  }) => {
    await prepare(page);
    const { drawing, errors, before } = await open(page);
    await press(page, "Expand", 19);
    // Three frames
    await page.clock.runFor(50);
    await expect
      .poll(async () => before.parent.x - (await drawn(drawing)).parent.x)
      .toBeGreaterThan(20);
    await expect(page.getByText(/arrang/i)).toHaveCount(0);
    await expect
      .poll(async () => Object.keys(await spots(drawing, ALL)))
      .toEqual(ALL);
    const early = await drawn(drawing, ALL);
    await page.clock.runFor(2000);
    await expect.poll(() => offNow(drawing, early)).toEqual([]);
    expect(errors).toEqual([]);
  });

test("a change during a glide goes on from where the nodes are", async ({
  page,
}) => {
  const { drawing, errors, before } = await open(page);
  await press(page, "Expand", 19);
  await page.clock.runFor(200);
  await expect
    .poll(() => fromNow(drawing, "parent", before.parent))
    .toBeGreaterThan(5);
  const mid = await drawn(drawing);
  await press(page, "Expand further", 23);
  // One frame
  await page.clock.runFor(16);
  await expect
    .poll(() => fromNow(drawing, "parent", mid.parent))
    .toBeLessThan(apart(mid.parent, before.parent) / 2);
  await page.clock.runFor(2000);
  await expect.poll(() => offNow(drawing, { child: before.child })).toEqual([]);
  expect(errors).toEqual([]);
});

test("a node taken hold of during a glide follows the pointer, and the others arrive", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  const undisturbed = await open(other);
  await press(other, "Expand", 19);
  await other.clock.runFor(2000);
  await expect
    .poll(async () => (await drawn(undisturbed.drawing)).parent.x)
    .toBeLessThan(undisturbed.before.parent.x - 20);
  const end = await drawn(undisturbed.drawing);
  // How far the glide takes each node: the drawing library lets the view run on after a drag that ends in motion, so the
  // drag at the start may have left the two pages' views a few pixels apart
  const goes = (id: Id): Spot => ({
    x: end[id].x - undisturbed.before[id].x,
    y: end[id].y - undisturbed.before[id].y,
  });
  await other.close();

  const { drawing, errors, before } = await open(page);
  await press(page, "Expand", 19);
  await page.clock.runFor(200);
  await expect
    .poll(() => fromNow(drawing, "parent", before.parent))
    .toBeGreaterThan(5);
  const mid = await drawn(drawing);
  const box = (await drawing.boundingBox())!;
  const x = box.x + mid.parent.x;
  const y = box.y + mid.parent.y;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // The drawing library starts a drag where the first movement ends
  await page.mouse.move(x - 1, y + 1);
  await page.mouse.move(x - 90, y + 60, { steps: 5 });
  // As far from where it was read as the pointer went, to a few pixels: what is drawn during a glide is a frame behind
  const pointed = { x: mid.parent.x - 90, y: mid.parent.y + 60 };
  await page.clock.runFor(16);
  await expect.poll(() => fromNow(drawing, "parent", pointed)).toBeLessThan(10);
  const dropped = (await drawn(drawing)).parent;
  // Held while the rest of the glide goes by
  await page.clock.runFor(2000);
  await expect.poll(() => offNow(drawing, { parent: dropped })).toEqual([]);
  await page.mouse.up();
  await page.clock.runFor(2000);
  const arrived = Object.fromEntries(
    FIRST.map((id) => [
      id,
      { x: before[id].x + goes(id).x, y: before[id].y + goes(id).y },
    ]),
  );
  await expect
    .poll(() => offNow(drawing, { ...arrived, parent: dropped }))
    .toEqual([]);
  expect(errors).toEqual([]);
});

test("a force graph that shrinks settles again, and the view does not show it whole", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.goto("/?case=layout-force");
  const drawing = page.getByRole("img", { name: /^Layouts: / });
  const core: Id[] = ["top", "parent", "child"];
  const rest = async () => {
    await expect(drawing).not.toHaveAttribute("aria-busy", "true");
    return (await atRest(page, () => spots(drawing, core))) as Record<Id, Spot>;
  };
  await expect
    .poll(async () => Object.keys(await spots(drawing, core)), SLOW)
    .toEqual(core);
  const before = await rest();
  await page.getByRole("button", { name: "Cut the tail" }).click();
  await expect(drawing).toHaveAccessibleName(/^Layouts: 4 nodes/);
  await rest();
  await expect.poll(() => offNow(drawing, before)).not.toEqual([]);
  // Shown whole, the four nodes that are left would be drawn several times as large
  for (const [from, to] of [
    ["top", "parent"],
    ["parent", "child"],
  ] as const) {
    const grown = async () => {
      const now = await drawn(drawing, core);
      return apart(now[from], now[to]) / apart(before[from], before[to]);
    };
    await expect.poll(grown).toBeGreaterThan(0.5);
    await expect.poll(grown).toBeLessThan(2);
  }
  expect(errors).toEqual([]);
});
