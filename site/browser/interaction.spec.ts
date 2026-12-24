// What the pointer, the application's state and the view's methods do to the drawing. Each node of these pages has a
// colour of its own, and its box is where it stands.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  MOTION,
  atRest,
  drag,
  like,
  panAway,
  picture,
  settle,
  spots as spotsOf,
  watch,
  type Picture,
  type Rgb,
  type Spot,
} from "./page.ts";

const COLOURS = {
  a: [208, 0, 0],
  b: [0, 0, 208],
  c: [0, 160, 0],
  d: [208, 0, 208],
  e: [0, 160, 160],
  added: [128, 96, 64],
} satisfies Record<string, Rgb>;

type Id = keyof typeof COLOURS;
type Spots = Partial<Record<Id, Spot>>;

const ALL: Id[] = ["a", "b", "c", "d", "e"];

// The default colours of the states
const SELECTED: Rgb = [245, 158, 11];
const HOVERED: Rgb = [17, 24, 39];
const MUTED: Rgb = [229, 231, 235];
const OLIVE: Rgb = [128, 128, 0];
const EDGE: Rgb = [153, 153, 153];

// The colour of this page's labels, #ff6600, also where a font's thin strokes mix it with white; nothing else on the page is orange
const orange = ([r, g, b]: Rgb) => r > 200 && g - b > 40;

const spots = (drawing: Locator, ids: Id[] = ALL) =>
  spotsOf(drawing, COLOURS, ids);

async function open(page: Page, query: string, ids: Id[] = ALL) {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Interaction: / });
  await expect
    .poll(async () => Object.keys(await spots(drawing, ids)))
    .toEqual(ids);
  return { drawing, errors, home: await spots(drawing, ids) };
}

const events = (page: Page) =>
  page.getByRole("list", { name: "Events" }).getByRole("listitem");

const press = (page: Page, name: string) =>
  page.getByRole("button", { name }).click();

// How many pixels of a colour lie within `reach` of a point. The muted colour is near the page's white, so it is
// matched closely
function around(shown: Picture, at: Spot, colour: Rgb, reach = 30) {
  const passes =
    colour === MUTED
      ? (seen: Rgb) =>
          seen.every((value, i) => Math.abs(value - colour[i]) <= 6)
      : like(colour);
  let count = 0;
  for (let y = at.y - reach; y <= at.y + reach; y += 1)
    for (let x = at.x - reach; x <= at.x + reach; x += 1)
      if (passes(shown.at(x, y))) count += 1;
  return count;
}

const middle = (from: Spot, to: Spot) => ({
  x: (from.x + to.x) / 2,
  y: (from.y + to.y) / 2,
});

// How far each node is from where it was, to the nearest 3 px
const moved = (now: Spots, before: Spots, by: Spot = { x: 0, y: 0 }) =>
  Object.entries(before)
    .filter(([id, from]) => {
      const to = now[id as Id];
      return (
        !to ||
        Math.abs(to.x - from.x - by.x) > 3 ||
        Math.abs(to.y - from.y - by.y) > 3
      );
    })
    .map(([id]) => id);

test("a click with Ctrl, Cmd or Shift is reported as additive, and only the application selects", async ({
  page,
}) => {
  // Two clicks in quick succession are a double click to the drawing
  await page.clock.install();
  const { drawing, errors, home } = await open(page, "act-select");
  // On a Mac, Ctrl with a click opens the context menu and is no click: there ControlOrMeta is Cmd
  for (const [id, modifiers] of [
    ["a", []],
    ["b", ["ControlOrMeta"]],
    ["c", ["Meta"]],
    ["d", ["Shift"]],
  ] as const) {
    await drawing.click({ position: home[id]!, modifiers: [...modifiers] });
    await page.clock.fastForward(1000);
  }
  await expect(events(page)).toHaveText([
    "click a",
    "click b additive",
    "click c additive",
    "click d additive",
  ]);
  await page.mouse.move(0, 0);
  await settle(page);
  await expect
    .poll(async () => {
      const shown = await picture(drawing);
      return shown.find(like(SELECTED)).count;
    })
    .toBe(0);
  expect(errors).toEqual([]);
});

test("the selected nodes have the selected border, also under the pointer, until the selection ends", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-select");
  const rings = async () => {
    const shown = await picture(drawing);
    return ALL.filter((id) => around(shown, home[id]!, SELECTED) > 100);
  };
  await press(page, "Select a and b");
  await expect.poll(rings).toEqual(["a", "b"]);
  // Selected comes after hovered
  await drawing.hover({ position: home.a! });
  await settle(page);
  await expect.poll(rings).toEqual(["a", "b"]);
  await press(page, "Select nothing");
  await expect.poll(rings).toEqual([]);
  expect(errors).toEqual([]);
});

test("the node under the pointer has a border and its label, which goes when the pointer leaves", async ({
  page,
}) => {
  // The second has no room for its label among the others
  const { drawing, errors, home } = await open(page, "act-hover", ["a", "b"]);
  const marks = async () => {
    const shown = await picture(drawing);
    let count = 0;
    for (let y = -10; y <= 10; y += 1)
      for (let x = 10; x < 70; x += 1)
        if (orange(shown.at(home.b!.x + x, home.b!.y + y))) count += 1;
    return {
      border: around(shown, home.b!, HOVERED, 8) > 10,
      named: count > 20,
    };
  };
  await expect.poll(marks).toEqual({ border: false, named: false });
  await drawing.hover({ position: home.b! });
  await expect.poll(marks).toEqual({ border: true, named: true });
  await drawing.hover({ position: { x: 5, y: 5 } });
  await expect.poll(marks).toEqual({ border: false, named: false });
  expect(errors).toEqual([]);
});

test("the edge under the pointer is darkened and shows its label or type", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-hover", ["a", "b"]);
  const at = middle(home.a!, home.b!);
  // The height of what is drawn around the edge's middle: the edge alone is thin, its text is not
  const marks = async () => {
    const shown = await picture(drawing);
    const rows = new Set<number>();
    for (let y = -20; y <= 20; y += 1)
      // Short of the dots and the arrow head at its ends
      for (let x = -15; x <= 15; x += 1)
        if (shown.at(at.x + x, at.y + y).some((value) => value < 200))
          rows.add(y);
    return {
      // Beside its label, which may cover it
      dark: around(shown, { x: at.x - 30, y: at.y }, HOVERED, 3) > 0,
      written: rows.size > 7,
    };
  };
  await expect.poll(marks).toEqual({ dark: false, written: false });
  await drawing.hover({ position: at });
  await expect.poll(marks).toEqual({ dark: true, written: true });
  await drawing.hover({ position: { x: 5, y: 5 } });
  await expect.poll(marks).toEqual({ dark: false, written: false });
  expect(errors).toEqual([]);
});

test("a spotlight mutes all but the node, its neighbours and their edges, in the application's colour if it has one, without a style callback", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-spotlight");
  const count = page.getByRole("status", { name: "Style calls" });
  const look = async (muted: Rgb) => {
    const shown = await picture(drawing);
    const edge = (from: Id, to: Id, colour: Rgb) =>
      around(shown, middle(home[from]!, home[to]!), colour, 2) > 0;
    return {
      // Within the node: beside it run the edges, muted or not
      own: ALL.filter((id) => around(shown, home[id]!, COLOURS[id], 14) > 100),
      muted: ALL.filter((id) => around(shown, home[id]!, muted, 14) > 100),
      keptEdge: edge("a", "b", EDGE),
      mutedEdge: edge("b", "c", MUTED),
    };
  };
  await press(page, "Mark the style calls");
  await press(page, "Spotlight a");
  await expect
    .poll(() => look(MUTED))
    .toEqual({
      own: ["a", "b"],
      muted: ["c", "d", "e"],
      keptEdge: true,
      mutedEdge: true,
    });
  await press(page, "Count the style calls");
  await expect(count).toHaveText("0");

  await press(page, "Mute in olive");
  await expect
    .poll(() => look(OLIVE))
    .toMatchObject({
      own: ["a", "b"],
      muted: ["c", "d", "e"],
    });

  await press(page, "Mark the style calls");
  await press(page, "No spotlight");
  await expect.poll(() => look(OLIVE)).toMatchObject({ own: ALL, muted: [] });
  await press(page, "Count the style calls");
  await expect(count).toHaveText("0");
  expect(errors).toEqual([]);
});

test("a hidden node is gone with its edges and counts, and hiding it moves no other, also through a new layout", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-hide");
  // c alone stands furthest to the right: a layout or a fit without it would move the others
  const { c, ...others } = home;
  await press(page, "Hide c");
  await expect(drawing).toHaveAccessibleName("Interaction: 4 nodes, 2 edges");
  await expect.poll(() => spots(drawing)).toEqual(others);
  await press(page, "Lay out again");
  await press(page, "Show it whole");
  await settle(page);
  await expect.poll(() => spots(drawing)).toEqual(others);
  await press(page, "Show all");
  await expect.poll(() => spots(drawing)).toEqual({ ...others, c });
  expect(errors).toEqual([]);
});

test("a double click on a node is reported with its two clicks and does not zoom; beside the nodes it still does", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-dblclick");
  await drawing.dblclick({ position: home.a! });
  await expect(events(page)).toHaveText([
    "click a",
    "click a",
    "double click a",
  ]);
  // Longer than a zoom lasts
  for (let time = 0; time < 30; time += 1) await settle(page);
  await expect.poll(() => spots(drawing)).toEqual(home);
  await drawing.dblclick({ position: home.a!, modifiers: ["Shift"] });
  await expect(events(page)).toHaveText([
    "click a",
    "click a",
    "double click a",
    "click a additive",
    "click a additive",
    "double click a additive",
  ]);
  await drawing.dblclick({ position: { x: 20, y: 20 } });
  await expect.poll(() => spots(drawing)).not.toEqual(home);
  expect(errors).toEqual([]);
});

test("a click beside the nodes and edges is a background click, a click on a node is not", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, errors, home } = await open(page, "act-select");
  await drawing.click({ position: { x: 20, y: 20 } });
  await page.clock.fastForward(1000);
  await drawing.click({ position: home.a! });
  await expect(events(page)).toHaveText(["background", "click a"]);
  expect(errors).toEqual([]);
});

const BY = { x: 60, y: 40 };

test("a dragged node goes with the pointer and nothing else moves, stays when the data grow, and goes back with relayout()", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-drag");
  const { a, ...others } = home;
  const dragged = { x: a!.x + BY.x, y: a!.y + BY.y };
  await drag(page, drawing, BY, a);
  await expect
    .poll(async () => moved(await spots(drawing), { a: dragged, ...others }))
    .toEqual([]);
  await expect(events(page)).toHaveCount(0);

  await press(page, "Lay out again");
  await expect.poll(() => spots(drawing)).toEqual(home);

  await drag(page, drawing, BY, a);
  await press(page, "Add a node");
  await expect(drawing).toHaveAccessibleName(/6 nodes/);
  await settle(page);
  await expect
    .poll(async () => moved(await spots(drawing), { a: dragged, ...others }))
    .toEqual([]);
  expect(errors).toEqual([]);
});

test("with draggable false a drag on a node moves the view", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-pan");
  // Sideways only: the view glides on after a drag, and a node that leaves the drawing below would be cut off
  await drag(page, drawing, { x: BY.x, y: 0 }, home.a);
  const rested = await atRest(page, () => spots(drawing));
  const by = { x: rested.a!.x - home.a!.x, y: rested.a!.y - home.a!.y };
  expect(by.x).toBeGreaterThan(50);
  expect(moved(rested, home, by)).toEqual([]);
  expect(errors).toEqual([]);
});

// Whether a node stands in the middle of the drawing
const centred = async (drawing: Locator, id: Id) => {
  const { width, height } = (await drawing.boundingBox())!;
  const at = (await spots(drawing, [id]))[id];
  return (
    !!at && Math.abs(at.x - width / 2) < 5 && Math.abs(at.y - height / 2) < 5
  );
};

test("flyTo() brings a node that was panned out of view to the middle", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "act-fly");
  await panAway(page, drawing, () => spots(drawing));
  await press(page, "Fly to a");
  await expect.poll(() => centred(drawing, "a")).toBe(true);
  expect(errors).toEqual([]);
});

test("flyTo() does nothing for an unknown or a hidden node", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "act-fly");
  await press(page, "Hide c");
  await drag(page, drawing, BY);
  const rested = await atRest(page, () => spots(drawing));
  await press(page, "Fly to nobody");
  await press(page, "Fly to c");
  // Longer than a flight lasts
  for (let time = 0; time < 60; time += 1) await settle(page);
  await expect.poll(() => spots(drawing)).toEqual(rested);
  expect(errors).toEqual([]);
});

for (const [why, prepare, onTheNextFrames] of MOTION) {
  test(`with ${why}, flyTo() ${onTheNextFrames ? "jumps" : "passes between"}`, async ({
    page,
  }) => {
    await prepare(page);
    // The page's time stands still once paused, so a flight goes only as far as the test lets it
    await page.clock.install();
    const { drawing, errors } = await open(page, "act-fly");
    await panAway(page, drawing, () => spots(drawing));
    await atRest(page, () => spots(drawing));
    await page.clock.pauseAt(Date.now() + 60_000);
    await press(page, "Fly to a");
    // Three frames
    await page.clock.runFor(50);
    await expect.poll(() => centred(drawing, "a")).toBe(onTheNextFrames);
    await page.clock.runFor(5000);
    await expect.poll(() => centred(drawing, "a")).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("a press on the drawing stops a flight", async ({ page }) => {
  await page.clock.install();
  const { drawing, errors } = await open(page, "act-fly");
  await panAway(page, drawing, () => spots(drawing));
  await atRest(page, () => spots(drawing));
  await page.clock.pauseAt(Date.now() + 60_000);
  await press(page, "Fly to a");
  await page.clock.runFor(50);
  const box = (await drawing.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.clock.runFor(5000);
  expect(await centred(drawing, "a")).toBe(false);
  await page.mouse.up();
  // It can still be sent there
  await press(page, "Fly to a");
  await page.clock.runFor(5000);
  await expect.poll(() => centred(drawing, "a")).toBe(true);
  expect(errors).toEqual([]);
});

test("data that arrive during a drag do not take the node from the pointer", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-drag");
  const { b, c, d, e } = home;
  const box = (await drawing.boundingBox())!;
  await page.mouse.move(box.x + b!.x, box.y + b!.y);
  await page.mouse.down();
  await page.mouse.move(box.x + b!.x + 1, box.y + b!.y + 1);
  await page.mouse.move(box.x + b!.x + 20, box.y + b!.y + 20);
  // Without the pointer, which is busy. The first node leaves the data, a new one comes
  await page
    .getByRole("button", { name: "Hide a", exact: true })
    .dispatchEvent("click");
  await page.getByRole("button", { name: "Add a node" }).dispatchEvent("click");
  await expect(drawing).toHaveAccessibleName(/5 nodes/);
  await page.mouse.move(box.x + b!.x + BY.x, box.y + b!.y + BY.y, { steps: 5 });
  await page.mouse.up();
  const dragged = { x: b!.x + BY.x, y: b!.y + BY.y };
  await expect
    .poll(async () =>
      moved(await spots(drawing), { b: dragged, c: c!, d: d!, e: e! }),
    )
    .toEqual([]);
  await expect(events(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("quick clicks on two nodes, and quick pans, are no double click", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-dblclick");
  await drawing.click({ position: home.a! });
  await drawing.click({ position: home.b! });
  await expect(events(page)).toHaveText(["click a", "click b"]);
  // Within the page: beyond its edge Firefox tells no true position
  const from = { x: 100, y: 20 };
  await drag(page, drawing, { x: 30, y: 0 }, from);
  await drag(page, drawing, { x: -30, y: 0 }, from);
  const rested = await atRest(page, () => spots(drawing));
  // Moved by the glide at most, but not zoomed
  expect(rested.b!.x - rested.a!.x).toBeCloseTo(home.b!.x - home.a!.x, -1);
  await expect(events(page)).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("a node that is hidden between the press and the first movement is not dragged, nor is another", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-drag");
  const { a, ...others } = home;
  const box = (await drawing.boundingBox())!;
  await page.mouse.move(box.x + a!.x, box.y + a!.y);
  await page.mouse.down();
  await page
    .getByRole("button", { name: "Hide a", exact: true })
    .dispatchEvent("click");
  await expect(drawing).toHaveAccessibleName(/4 nodes/);
  await page.mouse.move(box.x + a!.x + 40, box.y + a!.y, { steps: 5 });
  await page.mouse.up();
  await settle(page);
  // The view may have gone with the pointer (sideways: below, nodes would be cut off), no node on its own
  const rested = await atRest(page, () => spots(drawing));
  const by = { x: rested.b!.x - home.b!.x, y: rested.b!.y - home.b!.y };
  expect(moved(rested, others, by)).toEqual([]);
  expect(errors).toEqual([]);
});

test("a node that is hidden while it is dragged stays where it was then", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-drag");
  const { a, ...others } = home;
  const box = (await drawing.boundingBox())!;
  const x = box.x + a!.x;
  const y = box.y + a!.y;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 1, y + 1);
  await page.mouse.move(x + 40, y + 60);
  await page
    .getByRole("button", { name: "Hide a", exact: true })
    .dispatchEvent("click");
  await expect(drawing).toHaveAccessibleName(/4 nodes/);
  await page.mouse.move(x + 100, y + 160, { steps: 5 });
  await page.mouse.up();
  await press(page, "Show all");
  const then = { a: { x: a!.x + 40, y: a!.y + 60 }, ...others };
  await expect.poll(async () => moved(await spots(drawing), then)).toEqual([]);
  expect(errors).toEqual([]);
});

// What the library picks under the pointer comes some frames later: with the pointer at rest over another node it comes
// after the drag has ended, in each run
test("a node that is hidden while it is dragged is let go over another one: that is hovered, and nothing fails", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-drag");
  const box = (await drawing.boundingBox())!;
  const at = (spot: Spot) => [box.x + spot.x, box.y + spot.y] as const;
  await page.mouse.move(...at(home.a!));
  await page.mouse.down();
  await page.mouse.move(...at({ x: home.a!.x + 1, y: home.a!.y + 1 }));
  await page.mouse.move(...at({ x: home.a!.x + 40, y: home.a!.y + 60 }));
  await settle(page);
  await page
    .getByRole("button", { name: "Hide a", exact: true })
    .dispatchEvent("click");
  await expect(drawing).toHaveAccessibleName(/4 nodes/);
  await page.mouse.move(...at(home.b!), { steps: 3 });
  await settle(page);
  await settle(page);
  await page.mouse.up();
  await expect
    .poll(async () => around(await picture(drawing), home.b!, HOVERED))
    .toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test("a node that is dragged out of the drawing and let go there is no longer hovered", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-drag");
  const box = (await drawing.boundingBox())!;
  const at = (spot: Spot) => [box.x + spot.x, box.y + spot.y] as const;
  const border = async () => {
    const shown = await picture(drawing);
    const [now] = Object.values(await spots(drawing, ["a"]));
    return now ? around(shown, now, HOVERED) : -1;
  };
  await page.mouse.move(...at(home.a!));
  await expect.poll(border).toBeGreaterThan(20);
  await page.mouse.down();
  await page.mouse.move(...at({ x: home.a!.x + 5, y: home.a!.y }));
  // Some of the node is still in view
  await page.mouse.move(...at({ x: home.a!.x, y: -4 }), { steps: 4 });
  await settle(page);
  await page.mouse.up();
  await page.mouse.move(box.x + home.a!.x, 1);
  await expect.poll(border).toBe(0);
  expect(errors).toEqual([]);
});

test("quick turns of the wheel zoom as far as the drawing library takes them", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "act-pan");
  // Two events in one glide, as a trackpad sends them
  await drawing.evaluate(async (element, { x, y }) => {
    const box = element.getBoundingClientRect();
    const at = { clientX: box.x + x, clientY: box.y + y };
    const turn = () =>
      document.elementFromPoint(at.clientX, at.clientY)!.dispatchEvent(
        new WheelEvent("wheel", {
          ...at,
          deltaY: -100,
          bubbles: true,
          cancelable: true,
        }),
      );
    turn();
    await new Promise((next) => setTimeout(next, 20));
    turn();
  }, home.b);
  const rested = await atRest(page, () => spots(drawing, ["a", "b"]));
  expect(rested.b!.x - rested.a!.x).toBeGreaterThan(
    1.4 * (home.b!.x - home.a!.x),
  );
  expect(errors).toEqual([]);
});
