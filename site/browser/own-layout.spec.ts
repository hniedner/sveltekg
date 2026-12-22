// A layout of the application's own, as it is drawn. The page's function promises its answers and a button gives each,
// so a test looks as long as it wants while one is awaited. Which calls are made and what is made of an answer is
// src/lib/layout/own-layout.test.ts.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  drag,
  panAway,
  settle,
  spots as spotsOf,
  watch,
  type Rgb,
  type Spot,
} from "./page.ts";

const COLOURS = {
  child: [208, 0, 0],
  parent: [0, 0, 208],
  top: [0, 160, 0],
  fourth: [208, 0, 208],
  added: [0, 160, 160],
  lone: [128, 96, 64],
} satisfies Record<string, Rgb>;

type Id = keyof typeof COLOURS;
type Spots = Partial<Record<Id, Spot>>;

const FIRST: Id[] = ["child", "parent", "top", "fourth"];
const ALL: Id[] = [...FIRST, "added", "lone"];

// Where the page's functions put the nodes from the child, in the graph's units, y upwards
const CALM = { parent: [160, 0], top: [0, 130], fourth: [-150, 80] } as const;
const TURNED = {
  parent: [0, -130],
  top: [160, 0],
  fourth: [-150, -190],
} as const;
const GROWN = {
  parent: [240, 40],
  top: [20, 130],
  fourth: [-220, 80],
  added: [-70, -90],
  lone: [70, -90],
} as const;
type Shape = Partial<Record<Id, readonly [number, number]>>;

const spots = (drawing: Locator, ids: Id[] = FIRST) =>
  spotsOf(drawing, COLOURS, ids);

const inView = async (drawing: Locator, ids: Id[] = FIRST) =>
  Object.keys(await spots(drawing, ids));

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

const list = (page: Page, name: string) =>
  page.getByRole("list", { name }).getByRole("listitem");
const calls = (page: Page) => list(page, "Calls");
const heard = (page: Page) => list(page, "Layouts heard");
const issues = (page: Page) => list(page, "Issues heard");

const OWN = "none of the package's";

const notice = (page: Page) => page.getByText(/arrang/i);
const isBusy = (drawing: Locator) =>
  expect(drawing).toHaveAttribute("aria-busy", "true");
const isAtRest = (drawing: Locator) =>
  expect(drawing).not.toHaveAttribute("aria-busy", "true");

async function visit(page: Page, query: string) {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Own layout: / });
  await expect(calls(page)).toHaveCount(1);
  return { drawing, errors };
}

// Drawn and at rest
async function open(page: Page, query: string) {
  const { drawing, errors } = await visit(page, query);
  if (query === "own-promise") await button(page, "Answer 1").click();
  await expect.poll(() => inView(drawing)).toEqual(FIRST);
  await isAtRest(drawing);
  const home = (await atRest(page, () => spots(drawing))) as Record<Id, Spot>;
  // Pixels for each of the graph's units
  const scale = (home.parent.x - home.child.x) / CALM.parent[0];
  return { drawing, errors, home, scale };
}

// The nodes that are not within 3 px of where they are expected
const off = async (drawing: Locator, wanted: Spots) => {
  const found = await spots(drawing, Object.keys(wanted) as Id[]);
  return (Object.keys(wanted) as Id[]).filter(
    (id) =>
      !found[id] ||
      Math.hypot(found[id].x - wanted[id]!.x, found[id].y - wanted[id]!.y) > 3,
  );
};

const areAt = (drawing: Locator, wanted: Spots) =>
  expect.poll(() => off(drawing, wanted)).toEqual([]);

// The spots of a shape around the child's
const around = (child: Spot, scale: number, shape: Shape): Spots => ({
  child,
  ...Object.fromEntries(
    Object.entries(shape).map(([id, [x, y]]) => [
      id,
      { x: child.x + scale * x, y: child.y - scale * y },
    ]),
  ),
});

// Both shapes in the same box, so the child of the turned one is as much higher as its place is
const turned = ({ child }: Record<Id, Spot>, scale: number) =>
  around({ x: child.x, y: child.y - 130 * scale }, scale, TURNED);

test("a function's places are drawn, y upwards, and onlayout hears undefined for them", async ({
  page,
}) => {
  const { drawing, errors, home, scale } = await open(page, "own-sync");
  expect(scale).toBeGreaterThan(0.5);
  await areAt(drawing, around(home.child, scale, CALM));
  await expect(calls(page)).toHaveText(["6 nodes, {}, read 1"]);
  await expect(heard(page)).toHaveText([OWN]);
  await button(page, "Another function").click();
  await areAt(drawing, turned(home, scale));
  // Undefined still
  await expect(heard(page)).toHaveText([OWN]);
  expect(errors).toEqual([]);
});

test("neither a function that answers at once nor a layout of the package is waited for", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, errors, home, scale } = await open(page, "own-sync");
  await page
    .getByRole("group", { name: "Own layout", exact: true })
    .evaluate((group) => {
      const waits: string[] = [];
      Object.assign(window, { waits });
      new MutationObserver(() => {
        if (group.querySelector("[aria-busy=true]")) waits.push("busy");
        if (/arrang/i.test(group.textContent)) waits.push("notice");
      }).observe(group, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      });
    });
  await button(page, "To the grid and to another function").click();
  // Heard before the click's own handler was through
  await expect(page.getByText(/^At once:/)).toHaveText(`At once: grid, ${OWN}`);
  await areAt(drawing, turned(home, scale));
  await button(page, "Grow").click();
  await expect.poll(() => inView(drawing, ALL)).toEqual(ALL);
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { waits: string[] }).waits),
    )
    .toEqual([]);
  expect(errors).toEqual([]);
});

for (const reducedMotion of ["no-preference", "reduce"] as const)
  test(`until the first answer is there a notice stands in place of the drawing, then the graph is whole (reduced motion: ${reducedMotion})`, async ({
    page,
    context,
  }) => {
    const { home } = await open(await context.newPage(), "own-sync");
    await page.emulateMedia({ reducedMotion });
    const { drawing, errors } = await visit(page, "own-promise");
    await expect(notice(page)).toBeVisible();
    await isBusy(drawing);
    await settle(page);
    await expect.poll(() => inView(drawing)).toEqual([]);
    await expect(heard(page)).toHaveCount(0);
    await button(page, "Answer 1").click();
    await areAt(drawing, home);
    await expect(notice(page)).toHaveCount(0);
    await isAtRest(drawing);
    await expect(heard(page)).toHaveText([OWN]);
    await expect(calls(page)).toHaveCount(1);
    expect(errors).toEqual([]);
  });

for (const [name, wanted] of [
  ["Another function", turned],
  ["Other options", (home: Spots) => home],
  ["Lay out again", (home: Spots) => home],
] as const)
  test(`"${name}" puts the notice back until the answer is there, and then shows the graph whole`, async ({
    page,
  }) => {
    const { drawing, errors, home, scale } = await open(page, "own-promise");
    await panAway(page, drawing, () => spots(drawing));
    await button(page, name).click();
    await expect(notice(page)).toBeVisible();
    await isBusy(drawing);
    await button(page, "Answer 2").click();
    await areAt(drawing, wanted(home, scale));
    await expect(notice(page)).toHaveCount(0);
    await isAtRest(drawing);
    expect(errors).toEqual([]);
  });

test("while the answer for a graph that has grown is awaited the picture stays, busy and without a notice, the new nodes by their neighbour", async ({
  page,
}) => {
  const { drawing, errors, home, scale } = await open(page, "own-promise");
  await button(page, "Grow").click();
  await expect(calls(page)).toHaveCount(2);
  await isBusy(drawing);
  await expect.poll(() => inView(drawing, ALL)).toEqual(ALL);
  await areAt(drawing, home);
  await expect(notice(page)).toHaveCount(0);
  await expect
    .poll(async () => {
      const now = (await spots(drawing, ALL)) as Record<Id, Spot>;
      return (["added", "lone"] as const).filter(
        (id) =>
          Math.hypot(now[id].x - home.child.x, now[id].y - home.child.y) >
          100 * scale,
      );
    })
    .toEqual([]);
  // Another style is drawn meanwhile, and asks for nothing
  await button(page, "Wider edges").click();
  await settle(page);
  await areAt(drawing, home);
  await isBusy(drawing);
  await expect(calls(page)).toHaveCount(2);
  await button(page, "Answer 2").click();
  await areAt(drawing, around(home.child, scale, GROWN));
  await isAtRest(drawing);
  expect(errors).toEqual([]);
});

for (const query of ["own-sync", "own-promise"])
  test(`the nodes glide to the answer for a graph that has grown (${query})`, async ({
    page,
  }) => {
    await page.clock.install();
    const { drawing, errors, home, scale } = await open(page, query);
    // From here the page's time goes only as far as the test lets it
    await page.clock.pauseAt(Date.now() + 60_000);
    await button(page, "Grow").click();
    if (query === "own-promise") await button(page, "Answer 2").click();
    await expect(drawing).toHaveAccessibleName(/^Own layout: 8 nodes/);
    await page.clock.runFor(200);
    const end = around(home.child, scale, GROWN);
    // On the way: neither where it was nor where it goes
    await expect
      .poll(async () => {
        const { child, parent } = await spots(drawing);
        const gone = ((parent?.x ?? 0) - home.parent.x) / scale;
        return {
          stayed: Math.abs((child?.x ?? 0) - home.child.x) < 3,
          underway: gone > 5 && gone < 75,
        };
      })
      .toEqual({ stayed: true, underway: true });
    await page.clock.runFor(2000);
    await areAt(drawing, end);
    await isAtRest(drawing);
    expect(errors).toEqual([]);
  });

test("of two answers that are awaited only the latest is drawn, and an earlier failure is not told", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "own-promise");
  await button(page, "Grow").click();
  await button(page, "Grow further").click();
  await expect(calls(page)).toHaveCount(3);
  await button(page, "Answer 2").click();
  await settle(page);
  await areAt(drawing, home);
  await isBusy(drawing);
  await button(page, "Answer 3").click();
  await isAtRest(drawing);
  const end = await atRest(page, () => spots(drawing));
  await expect.poll(() => off(drawing, home)).not.toEqual([]);
  await button(page, "Lay out again").click();
  await button(page, "Lay out again").click();
  await expect(calls(page)).toHaveCount(5);
  await button(page, "Answer 5").click();
  await expect(notice(page)).toHaveCount(0);
  await button(page, "Fail 4").click();
  await settle(page);
  await expect.poll(() => inView(drawing)).toEqual(Object.keys(end));
  await expect(issues(page)).toHaveCount(0);
  await expect(heard(page)).toHaveText([OWN]);
  expect(errors).toEqual([]);
});

test("a node that is dragged while an answer is awaited stays where it is dropped, and the others go to the answer", async ({
  page,
}) => {
  const { drawing, errors, home, scale } = await open(page, "own-promise");
  await button(page, "Grow").click();
  await isBusy(drawing);
  await expect.poll(() => inView(drawing, ALL)).toEqual(ALL);
  const by = { x: 60, y: -70 };
  await drag(page, drawing, by, home.parent);
  const parent = { x: home.parent.x + by.x, y: home.parent.y + by.y };
  await areAt(drawing, { ...home, parent });
  await isBusy(drawing);
  await button(page, "Answer 2").click();
  await areAt(drawing, { ...around(home.child, scale, GROWN), parent });
  await isAtRest(drawing);
  expect(errors).toEqual([]);
});

test("a zoom while an answer is awaited works, and the answer leaves the view there", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, errors, scale } = await open(page, "own-promise");
  await button(page, "Grow").click();
  await isBusy(drawing);
  await button(page, "Zoom in").click();
  const width = async () => {
    const { child, parent } = await spots(drawing);
    return Math.round(((parent?.x ?? 0) - (child?.x ?? 0)) / scale / 10);
  };
  // One step closer is half as large again
  await expect.poll(width).toBe(24);
  await isBusy(drawing);
  const { child } = (await spots(drawing)) as Record<Id, Spot>;
  await button(page, "Answer 2").click();
  await isAtRest(drawing);
  await areAt(drawing, { child });
  await expect.poll(width).toBe(36);
  expect(errors).toEqual([]);
});

test("flyTo() while an answer is awaited brings its node to the middle", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, errors } = await open(page, "own-promise");
  await button(page, "Grow").click();
  await isBusy(drawing);
  await button(page, "Fly to the parent").click();
  const { width, height } = (await drawing.boundingBox())!;
  await areAt(drawing, { parent: { x: width / 2, y: height / 2 } });
  await isBusy(drawing);
  expect(errors).toEqual([]);
});

for (const [query, fails] of [
  ["own-throws", "throws"],
  ["own-promise", "rejects"],
] as const)
  test(`when the function ${fails} the graph is laid out by force, which is told once`, async ({
    page,
  }) => {
    const { drawing, errors } = await visit(page, query);
    if (query === "own-promise") await button(page, "Fail 1").click();
    await expect.poll(() => inView(drawing)).toEqual(FIRST);
    await isAtRest(drawing);
    await expect(notice(page)).toHaveCount(0);
    await button(page, "Wider edges").click();
    await settle(page);
    await expect(issues(page)).toHaveText(["failed-layout: no idea"]);
    await expect(heard(page)).toHaveText(["force"]);
    await expect(calls(page)).toHaveCount(1);
    expect(errors).toEqual([]);
  });

test("a node that the answer leaves out is drawn and told once, and not again with the next data, whose answer has it", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "own-gaps");
  const told = ["unplaced-node: fourth, the page's own object"];
  await expect(issues(page)).toHaveText(told);
  await button(page, "Wider edges").click();
  await settle(page);
  await expect(issues(page)).toHaveText(told);
  await button(page, "Grow").click();
  await expect.poll(() => inView(drawing, ALL)).toEqual(ALL);
  await isAtRest(drawing);
  await expect(issues(page)).toHaveText(told);
  expect(errors).toEqual([]);
});

test("the function is given hidden nodes too, and is not called again by hiding, by state it reads or by equal data and options", async ({
  page,
}) => {
  const { drawing, errors, home } = await open(page, "own-sync");
  await button(page, "Hide the top").click();
  await expect(drawing).toHaveAccessibleName(/^Own layout: 5 nodes/);
  await button(page, "Change what the function reads").click();
  await expect(page.getByText("State: 2")).toBeVisible();
  await button(page, "The same in new objects").click();
  await settle(page);
  await expect(calls(page)).toHaveText(["6 nodes, {}, read 1"]);
  const { child, parent, fourth } = home;
  await areAt(drawing, { child, parent, fourth });
  await button(page, "Other options").click();
  await expect(calls(page)).toHaveText([
    "6 nodes, {}, read 1",
    '6 nodes, {"direction":"LR"}, read 2',
  ]);
  expect(errors).toEqual([]);
});

for (const comes of ["Answer 1", "Fail 1"])
  test(`"${comes}" after the graph was taken off the page does nothing`, async ({
    page,
  }) => {
    const { drawing, errors } = await visit(page, "own-promise");
    await isBusy(drawing);
    await button(page, "Take it off the page").click();
    await expect(drawing).toHaveCount(0);
    await button(page, comes).click();
    await settle(page);
    await expect(issues(page)).toHaveCount(0);
    await expect(heard(page)).toHaveCount(0);
    await expect(calls(page)).toHaveCount(1);
    expect(errors).toEqual([]);
  });

test("options that are changed in place have the function asked again", async ({
  page,
}) => {
  await open(page, "own-sync");
  await button(page, "Other options").click();
  await expect(calls(page)).toHaveCount(2);
  await button(page, "Turn the options in place").click();
  await expect(calls(page).last()).toHaveText(
    '6 nodes, {"direction":"RL"}, read 1',
  );
});

for (const [reducedMotion, grown] of [
  ["no-preference", false],
  ["reduce", false],
  ["no-preference", true],
  ["reduce", true],
] as const)
  test(`flyTo() while ${grown ? "an answer for a graph that has grown" : "the first answer"} is awaited ends at the node's place in the answer (reduced motion: ${reducedMotion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    const { drawing } = grown
      ? await open(page, "own-promise")
      : await visit(page, "own-promise");
    if (grown) await button(page, "Grow").click();
    await isBusy(drawing);
    await button(page, "Fly to the parent").click();
    await settle(page);
    await button(page, grown ? "Answer 2" : "Answer 1").click();
    const { width, height } = (await drawing.boundingBox())!;
    await expect
      .poll(() => off(drawing, { parent: { x: width / 2, y: height / 2 } }))
      .toEqual([]);
  });

for (const last of ["Show it whole", "Lay out again"])
  test(`"${last}" after flyTo() while the first answer is awaited shows the graph whole`, async ({
    page,
    context,
  }) => {
    const { home } = await open(await context.newPage(), "own-sync");
    const { drawing } = await visit(page, "own-promise");
    await button(page, "Fly to the parent").click();
    await settle(page);
    await button(page, last).click();
    await button(page, "Answer 1").click();
    if (last === "Lay out again") await button(page, "Answer 2").click();
    await expect(notice(page)).toHaveCount(0);
    // Longer than the view would glide
    await atRest(page, () => spots(drawing));
    await expect.poll(() => off(drawing, home)).toEqual([]);
  });

test("what was wrong with one graph's layout is not told of the next", async ({
  page,
}) => {
  await open(page, "own-gaps");
  await expect(issues(page)).toHaveCount(1);
  await button(page, "Empty it").click();
  await expect(page.getByText("No graph to show")).toBeVisible();
  await settle(page);
  await expect(issues(page)).toHaveCount(1);
});
