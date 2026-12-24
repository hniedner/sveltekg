// The graph by keyboard, on a page whose grid of nine nodes is a b c over d e f over g h i. Each node has a colour of
// its own: where it is drawn is where its box of that colour is.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  MOTION,
  atRest,
  contrast,
  drag,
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
  f: [0, 255, 255],
  g: [128, 128, 0],
  h: [255, 102, 0],
  i: [96, 0, 192],
  z: [0, 160, 160],
} satisfies Record<string, Rgb>;

type Id = keyof typeof COLOURS;

const ALL: Id[] = [..."abcdefghi"] as Id[];
const STEP = 1.5;

const spots = (drawing: Locator, ids: Id[] = ALL) =>
  spotsOf(drawing, COLOURS, ids);

const named = (id: Id) => `Node ${id}, ${id === "e" ? "organ" : "no type"}`;

function parts(page: Page, label = "Keyboard") {
  const graph = page.getByRole("group", { name: label, exact: true });
  const application = graph.getByRole("application");
  return {
    graph,
    application,
    button: application.getByRole("button"),
    drawing: graph.getByRole("img"),
  };
}

const list = (page: Page, name: "Events" | "Keys") =>
  page.getByRole("list", { name }).getByRole("listitem");
const pageButton = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
// By script, which leaves the focus where it is
const act = (page: Page, name: string) =>
  pageButton(page, name).dispatchEvent("click");

async function open(page: Page, query = "keys", ids: Id[] = ALL) {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const { drawing, ...rest } = parts(page);
  // The first picture alone can take five seconds on a loaded machine
  await expect
    .poll(async () => Object.keys(await spots(drawing, ids)), {
      timeout: 15_000,
    })
    .toEqual(ids);
  return { drawing, ...rest, errors, home: await spots(drawing, ids) };
}

// WebKit, as Safari, takes Tab to every control only with Alt
const tab = (page: Page, browserName: string, back = false) =>
  page.keyboard.press(
    [browserName === "webkit" && "Alt", back && "Shift", "Tab"]
      .filter(Boolean)
      .join("+"),
  );

// The focus arrives from the button before the graph, as a keyboard brings it
async function enter(page: Page, browserName: string) {
  await pageButton(page, "Before").focus();
  await tab(page, browserName);
  await expect(parts(page).button).toBeFocused();
}

const press = async (page: Page, ...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key);
};

// Whether the button's middle is within 3 px of the node's, as drawn
async function isOver(page: Page, id: Id) {
  const { drawing, button } = parts(page);
  const at = (await spots(drawing, [id]))[id];
  const over = await drawing.boundingBox();
  const box = await button.boundingBox();
  return (
    !!at &&
    !!over &&
    !!box &&
    Math.abs(box.x + box.width / 2 - over.x - at.x) <= 3 &&
    Math.abs(box.y + box.height / 2 - over.y - at.y) <= 3
  );
}

const over = (page: Page, id: Id) =>
  expect.poll(() => isOver(page, id)).toBe(true);

const current = async (page: Page, id: Id) => {
  await expect(parts(page).button).toHaveAccessibleName(named(id));
  await over(page, id);
};

test("the drawing is one stop for Tab, in both directions", async ({
  page,
  browserName,
}) => {
  const { button, errors } = await open(page);
  await expect(button).toHaveCount(1);
  await enter(page, browserName);
  await press(page, "ArrowRight");
  await tab(page, browserName);
  await expect(pageButton(page, "Closer")).toBeFocused();
  await tab(page, browserName, true);
  await expect(button).toBeFocused();
  await tab(page, browserName, true);
  await expect(pageButton(page, "Before")).toBeFocused();
  await expect(button).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("the focus arrives at the node nearest the middle, then at the one that was current, whatever is selected since", async ({
  page,
  browserName,
}) => {
  await open(page);
  await expect(list(page, "Events")).toHaveCount(0);
  await enter(page, browserName);
  await current(page, "e");
  await press(page, "ArrowRight");
  await current(page, "f");
  await tab(page, browserName, true);
  await act(page, "Select a and i");
  await tab(page, browserName);
  await current(page, "f");
  await expect(list(page, "Events")).toHaveText([
    "current e",
    "current f",
    "current f",
  ]);
});

test("the focus arrives at the first selected node that is shown, before the one in the middle", async ({
  page,
  browserName,
}) => {
  const { drawing } = await open(page);
  await act(page, "Select c and h");
  await act(page, "Hide c");
  await expect(drawing).toHaveAccessibleName("Keyboard: 8 nodes, 1 edge");
  await enter(page, browserName);
  await current(page, "h");
});

test("each arrow goes to the neighbour that way, and at the edge of the graph to none", async ({
  page,
  browserName,
}) => {
  const { drawing, home } = await open(page);
  await enter(page, browserName);
  for (const [key, id] of [
    ["ArrowRight", "f"],
    ["ArrowDown", "i"],
    ["ArrowLeft", "h"],
    ["ArrowUp", "e"],
    ["ArrowUp", "b"],
    ["ArrowLeft", "a"],
  ] as const) {
    await press(page, key);
    await current(page, id);
  }
  await press(page, "ArrowUp", "ArrowLeft");
  await settle(page);
  await current(page, "a");
  await expect.poll(() => spots(drawing)).toEqual(home);
  // Each arrow was kept from the page, also the two that led nowhere
  await expect(list(page, "Keys").filter({ hasText: "left" })).not.toHaveText([
    / left$/,
  ]);
  await expect(list(page, "Keys").filter({ hasText: / left$/ })).toHaveCount(0);
  await expect(list(page, "Events")).toHaveText(
    [..."efiheba"].map((id) => `current ${id}`),
  );
});

test("Space is a click on the current node, additive with Shift, Ctrl or Cmd, and Enter a double click", async ({
  page,
  browserName,
}) => {
  await open(page);
  await enter(page, browserName);
  await press(page, "Space", "Shift+Space", "Control+Space", "Meta+Space");
  await press(page, "Enter");
  await expect(list(page, "Events")).toHaveText([
    "current e",
    "click e",
    "click e additive",
    "click e additive",
    "click e additive",
    "double e",
  ]);
});

test("where the application listens to no double click, Enter is a click", async ({
  page,
  browserName,
}) => {
  await open(page, "keys-plain");
  await enter(page, browserName);
  await press(page, "Enter");
  await expect(list(page, "Events")).toHaveText(["current e", "click e"]);
});

// Where the node right of the middle one stands, from the drawing's middle, as a multiple of where it stood
const spread = async (drawing: Locator, home: Spot) => {
  const { width } = (await drawing.boundingBox())!;
  const at = (await spots(drawing, ["f"])).f;
  return at && (at.x - width / 2) / (home.x - width / 2);
};

test("plus and equals zoom in, minus out, and 0 shows the whole graph; the button stays on its node", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, home } = await open(page);
  await enter(page, browserName);
  const times = () => spread(drawing, home.f!);
  // Shift+Equal is how a US keyboard types the plus
  for (const [key, expected] of [
    ["+", STEP],
    ["-", 1],
    ["=", STEP],
    ["-", 1],
    ["Shift+Equal", STEP],
    ["0", 1],
    ["-", 1 / STEP],
    ["0", 1],
  ] as const) {
    await press(page, key);
    await expect.poll(times).toBeCloseTo(expected, 1);
    await current(page, "e");
  }
  await expect(list(page, "Keys").filter({ hasText: / left$/ })).toHaveCount(0);
});

test("Shift with an arrow moves the view that way, the button with its node, and 0 takes it back", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, home } = await open(page);
  await enter(page, browserName);
  // Which way the picture goes: against the view
  for (const [key, x, y] of [
    ["Shift+ArrowRight", -1, 0],
    ["Shift+ArrowLeft", 1, 0],
    ["Shift+ArrowUp", 0, 1],
    ["Shift+ArrowDown", 0, -1],
  ] as const) {
    await press(page, key);
    await expect
      .poll(async () => {
        const at = (await spots(drawing, ["e"])).e!;
        return [at.x - home.e!.x, at.y - home.e!.y].map((by) =>
          Math.abs(by) < 3 ? 0 : Math.sign(by),
        );
      })
      .toEqual([x, y]);
    await current(page, "e");
    await press(page, "0");
    await expect.poll(() => spots(drawing)).toEqual(home);
  }
  await expect(list(page, "Events")).toHaveText(["current e"]);
});

const LEFT = [
  "a",
  "q",
  "/",
  "Escape",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  "Delete",
  ...["Control", "Meta", "Alt"].flatMap((held) =>
    [
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "Enter",
      "+",
      "=",
      "-",
      "0",
    ]
      // Playwright's WebKit leaves the page for these with Control or Meta
      .filter((key) => held === "Alt" || !/Arrow(Left|Up)/.test(key))
      .map((key) => `${held}+${key}`),
  ),
  "Alt+Space",
  "Shift+Enter",
];

test("every other key, and these keys with other modifiers, are left to the page and change nothing", async ({
  page,
  browserName,
}) => {
  const { drawing, button, home } = await open(page);
  await enter(page, browserName);
  await press(page, ...LEFT);
  await expect(list(page, "Keys")).toHaveCount(LEFT.length);
  await expect(list(page, "Keys").filter({ hasText: / taken$/ })).toHaveCount(
    0,
  );
  await settle(page);
  await expect(button).toBeFocused();
  await current(page, "e");
  await expect.poll(() => spots(drawing)).toEqual(home);
  await expect(list(page, "Events")).toHaveText(["current e"]);
});

test("the button's name is the node's label and type, it is pressed while the node is selected, and the keys are described on the application", async ({
  page,
  browserName,
}) => {
  const { application, button } = await open(page);
  await expect(application).toHaveAccessibleDescription(
    "The keys of this page",
  );
  await enter(page, browserName);
  await expect(button).toHaveAccessibleName("Node e, organ");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  // The application's description is not said again on the button
  await expect(button).toHaveAccessibleDescription("");
  await act(page, "Select e");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await press(page, "ArrowRight");
  await expect(button).toHaveAccessibleName("Node f, no type");
  await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("without a selection passed the button says nothing of being pressed", async ({
  page,
  browserName,
}) => {
  const { button } = await open(page, "keys-plain");
  await enter(page, browserName);
  await expect(button).toHaveAccessibleName("Node e, organ");
  await expect(button).not.toHaveAttribute("aria-pressed");
});

test("the button stays on its node through a pan by the pointer, the wheel, a narrower drawing and fit()", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, home } = await open(page);
  await enter(page, browserName);
  const moved = async () => {
    const now = await atRest(page, () => spots(drawing, ["e"]));
    await over(page, "e");
    return now.e!;
  };
  // To a pixel: WebKit may draw a node half of one further after the view has been away
  const atHome = () =>
    expect
      .poll(async () => {
        const now = await spots(drawing);
        return ALL.filter((id) => {
          const [is, was] = [now[id], home[id]!];
          return !is || Math.hypot(is.x - was.x, is.y - was.y) > 1;
        });
      })
      .toEqual([]);
  await drag(page, drawing, { x: 60, y: 30 });
  expect((await moved()).x).toBeGreaterThan(home.e!.x + 30);
  await act(page, "Fit");
  await atHome();
  await over(page, "e");

  await drawing.hover({ position: home.e! });
  await page.mouse.wheel(0, -100);
  await expect.poll(() => spread(drawing, home.f!)).toBeGreaterThan(1.2);
  await moved();
  await act(page, "Fit");
  await atHome();

  await act(page, "Narrow");
  await expect.poll(() => spots(drawing, ["e"])).not.toEqual({ e: home.e });
  await moved();
});

test("a press on a node makes it current and focused, and the arrows go on from it", async ({
  page,
}) => {
  const { drawing, button, home } = await open(page);
  await drawing.click({ position: home.a! });
  await expect(button).toBeFocused();
  await current(page, "a");
  await expect(list(page, "Events")).toHaveText(["current a", "click a"]);
  await press(page, "ArrowRight");
  await current(page, "b");
});

test("a press on the background or an edge gives the focus and keeps the current node", async ({
  page,
  browserName,
}) => {
  await page.clock.install();
  const { drawing, button, home } = await open(page);
  await enter(page, browserName);
  await press(page, "ArrowLeft");
  await current(page, "d");
  const edge = {
    x: (home.h!.x + home.i!.x) / 2,
    y: (home.h!.y + home.i!.y) / 2,
  };
  for (const position of [{ x: 20, y: 20 }, edge]) {
    await pageButton(page, "Before").focus();
    await drawing.click({ position });
    // Two clicks in quick succession are a double click to the drawing
    await page.clock.fastForward(1000);
    await expect(button).toBeFocused();
    await current(page, "d");
  }
  await press(page, "ArrowRight");
  await current(page, "e");
});

test("the pointer reaches the node under the button: a click, a double click and a drag, which the button follows", async ({
  page,
  browserName,
}) => {
  await page.clock.install();
  const { drawing, button, home } = await open(page);
  await enter(page, browserName);
  await current(page, "e");
  const box = (await drawing.boundingBox())!;
  const at = { x: box.x + home.e!.x, y: box.y + home.e!.y };
  await page.mouse.click(at.x, at.y);
  await expect(list(page, "Events").filter({ hasText: "click e" })).toHaveCount(
    1,
  );
  await page.clock.fastForward(1000);
  await page.mouse.dblclick(at.x, at.y);
  await expect(
    list(page, "Events").filter({ hasText: "double e" }),
  ).toHaveCount(1);
  await page.clock.fastForward(1000);
  await drag(page, drawing, { x: 60, y: 30 }, home.e);
  await expect
    .poll(async () => (await spots(drawing, ["e"])).e!.x - home.e!.x)
    .toBeGreaterThan(50);
  await current(page, "e");
  await expect(button).toBeFocused();
});

// Away from the current node, whose colour is then nowhere in the drawing
const gone = (page: Page, id: Id) =>
  panAway(page, parts(page).drawing, () => spots(parts(page).drawing, [id]));

// How far the drawing and what is around it, up to the graph's group, are scrolled
const scrolled = (graph: Locator) =>
  graph.evaluate((group: HTMLElement) =>
    [group, ...Array.from(group.querySelectorAll<HTMLElement>("*"))]
      .filter((element) => element.scrollLeft !== 0 || element.scrollTop !== 0)
      .map((element) => element.outerHTML.slice(0, 60)),
  );

test("the focus that arrives at a node out of view brings it into view, and the browser scrolls nothing", async ({
  page,
  browserName,
}) => {
  // The page's time stands still once paused, so the node is still out of view when the browser would scroll to the
  // button. Once it is in view there is nothing left to scroll to, and a scroll would not show
  await page.clock.install();
  const { graph, drawing } = await open(page);
  await gone(page, "e");
  await atRest(page, () => spots(drawing));
  await page.clock.pauseAt(Date.now() + 60_000);
  await enter(page, browserName);
  await expect.poll(() => scrolled(graph)).toEqual([]);
  await page.clock.runFor(5000);
  await current(page, "e");
  await expect.poll(() => scrolled(graph)).toEqual([]);
});

// A node's box as drawn, away from the drawing's edges
async function inside(drawing: Locator, id: Id) {
  const { width, height, find } = await picture(drawing);
  const box = find((colour) =>
    colour.every((value, i) => Math.abs(value - COLOURS[id][i]) <= 24),
  );
  return box.count > 0 &&
    box.left > 5 &&
    box.top > 5 &&
    box.left + box.width < width - 5 &&
    box.top + box.height < height - 5
    ? box.width
    : undefined;
}

test("an arrow to a node out of view brings it into view without a change of the zoom", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, home } = await open(page);
  await enter(page, browserName);
  // So many that the outer column is out of view
  await press(page, "+", "+", "+", "+", "+");
  await expect.poll(() => inside(drawing, "f")).toBeUndefined();
  for (const [key, id] of [
    ["ArrowRight", "f"],
    ["ArrowDown", "i"],
  ] as const) {
    await press(page, key);
    await expect.poll(() => inside(drawing, id)).toBeDefined();
    await current(page, id);
  }
  // A node is as large at every zoom. As many steps back, two of them are as far apart as at first
  await press(page, "-", "-", "-", "-", "-");
  await expect
    .poll(async () => {
      const { f, i } = await spots(drawing, ["f", "i"]);
      const change = f && i && i.y - f.y - (home.i!.y - home.f!.y);
      return change !== undefined && Math.abs(change) <= 3;
    })
    .toBe(true);
});

for (const [why, prepare, onTheNextFrames] of MOTION) {
  test(`with ${why}, a node out of view ${onTheNextFrames ? "is there at once" : "glides into view"}`, async ({
    page,
    browserName,
  }) => {
    await prepare(page);
    // The page's time stands still once paused, so a glide goes only as far as the test lets it
    await page.clock.install();
    const { drawing } = await open(page);
    await page.clock.pauseAt(Date.now() + 60_000);
    await enter(page, browserName);
    for (const key of ["+", "+", "+", "+", "+"]) {
      await press(page, key);
      await page.clock.runFor(5000);
    }
    await expect.poll(() => inside(drawing, "f")).toBeUndefined();
    await press(page, "ArrowRight");
    // Three frames
    await page.clock.runFor(50);
    await expect
      .poll(async () => (await inside(drawing, "f")) !== undefined)
      .toBe(onTheNextFrames);
    await page.clock.runFor(5000);
    await expect
      .poll(async () => (await inside(drawing, "f")) !== undefined)
      .toBe(true);
  });
}

for (const [why, prepare, onTheNextFrames] of MOTION) {
  test(`with ${why}, the view that Shift and an arrow move ${onTheNextFrames ? "is there at once" : "glides"}`, async ({
    page,
    browserName,
  }) => {
    await prepare(page);
    // The page's time stands still once paused, so a glide goes only as far as the test lets it
    await page.clock.install();
    const { drawing, home } = await open(page);
    await page.clock.pauseAt(Date.now() + 60_000);
    await enter(page, browserName);
    const { width } = (await drawing.boundingBox())!;
    // A quarter of the view, against which the picture goes
    const isThere = async () => {
      const at = (await spots(drawing, ["e"])).e;
      return !!at && Math.abs(at.x - home.e!.x + width / 4) <= 3;
    };
    await press(page, "Shift+ArrowRight");
    // Three frames
    await page.clock.runFor(50);
    await expect.poll(isThere).toBe(onTheNextFrames);
    await page.clock.runFor(5000);
    await expect.poll(isThere).toBe(true);
  });
}

// Without b, d, e and h, the node nearest to the middle one's place is f, one column away; all others are further
const LESS = /^Keyboard: 5 nodes/;

for (const [what, name] of [
  ["hidden", "Hide b, d, e and h"],
  ["removed", "Remove b, d, e and h"],
] as const) {
  test(`when the current node is ${what}, the focus stays on the button, at the shown node nearest to its place`, async ({
    page,
    browserName,
  }) => {
    const { drawing, button } = await open(page);
    await enter(page, browserName);
    await current(page, "e");
    await act(page, name);
    await expect(drawing).toHaveAccessibleName(LESS);
    await expect(button).toBeFocused();
    await current(page, "f");
    await expect(list(page, "Events")).toHaveText(["current e", "current f"]);
  });

  test(`a node ${what} while the focus is elsewhere is reported only when the focus is back`, async ({
    page,
    browserName,
  }) => {
    const { drawing, button } = await open(page);
    await enter(page, browserName);
    await pageButton(page, "Before").focus();
    await act(page, name);
    await expect(drawing).toHaveAccessibleName(LESS);
    await settle(page);
    await expect(list(page, "Events")).toHaveText(["current e"]);
    await expect(pageButton(page, "Before")).toBeFocused();
    await tab(page, browserName);
    await expect(button).toBeFocused();
    await current(page, "f");
    await expect(list(page, "Events")).toHaveText(["current e", "current f"]);
  });
}

test("when the last node goes, the application element and the button go, and come back with the nodes", async ({
  page,
  browserName,
}) => {
  const { application, button } = await open(page);
  await enter(page, browserName);
  await act(page, "Hide all");
  await expect(button).toHaveCount(0);
  await expect(application).toHaveCount(0);
  await act(page, "Show all");
  await expect(button).toHaveCount(1);
  await expect(application).toHaveCount(1);
});

test("other data leave the focus on the button, at one of their nodes", async ({
  page,
  browserName,
}) => {
  const { button } = await open(page);
  await enter(page, browserName);
  await act(page, "Other data");
  await expect(button).toHaveAccessibleName(named("z"));
  await expect(button).toBeFocused();
  await over(page, "z");
  await expect(list(page, "Events")).toHaveText(["current e", "current z"]);
});

// How many pixels around a point differ between two pictures with the contrast WCAG asks of a focus indicator (3:1)
function changed(before: Picture, after: Picture, at: Spot, reach = 30) {
  let count = 0;
  for (let y = at.y - reach; y <= at.y + reach; y += 1)
    for (let x = at.x - reach; x <= at.x + reach; x += 1)
      if (contrast(before.at(x, y), after.at(x, y)) >= 3) count += 1;
  return count;
}

// As many as a line of 1 px around a node of the page, whose radius is 14 px
const RING = 88;

const middle = (from: Spot, to: Spot) => ({
  x: (from.x + to.x) / 2,
  y: (from.y + to.y) / 2,
});

const ringAt = async (drawing: Locator, before: Picture, at: Spot) =>
  changed(before, await picture(drawing), at);

// A pale node, a dark one, and one in the blue that browsers ring the focus with
const INKS = ["f5f5f5", "111111", "005fcc"];

for (const colorScheme of ["light", "dark"] as const) {
  for (const forcedColors of ["none", "active"] as const) {
    test(`the keyboard's focus shows on a pale, a dark and a blue node in the ${colorScheme} scheme with forced colours ${forcedColors}`, async ({
      page,
      browserName,
    }) => {
      await page.emulateMedia({ colorScheme, forcedColors });
      const others = ALL.filter((id) => id !== "e");
      for (const ink of INKS) {
        const { drawing, home } = await open(page, `keys-ink-${ink}`, others);
        const at = middle(home.d!, home.f!);
        const before = await picture(drawing);
        await enter(page, browserName);
        await expect
          .poll(() => ringAt(drawing, before, at), ink)
          .toBeGreaterThanOrEqual(RING);
      }
    });
  }
}

test("no focus ring shows after a press by the pointer, and it does after a key", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, button, home } = await open(page);
  const before = await picture(drawing);
  await drawing.click({ position: home.a! });
  await page.mouse.move(0, 0);
  await expect(button).toBeFocused();
  await current(page, "a");
  await settle(page);
  await expect.poll(() => ringAt(drawing, before, home.a!)).toBeLessThan(10);
  await press(page, "ArrowRight");
  await current(page, "b");
  await expect
    .poll(() => ringAt(drawing, before, home.b!))
    .toBeGreaterThanOrEqual(RING);
});

test("two graphs on a page are a stop each, with a current node and a description of their own, and axe finds no violation", async ({
  page,
  browserName,
}) => {
  const { application, button, errors } = await open(page, "keys-two");
  const second = parts(page, "Second");
  await expect(second.button).toHaveAccessibleName(/^Node /);
  await enter(page, browserName);
  await press(page, "ArrowRight");
  // The first graph's text comes between
  await tab(page, browserName);
  await expect(parts(page).graph.getByText(/^Graph as text/)).toBeFocused();
  await tab(page, browserName);
  await expect(second.button).toBeFocused();
  await expect(second.button).toHaveAccessibleName(named("e"));
  await press(page, "ArrowLeft");
  await expect(second.button).toHaveAccessibleName(named("d"));
  await expect(button).toHaveAccessibleName(named("f"));
  await expect(list(page, "Events")).toHaveText([
    "current e",
    "current f",
    "second e",
    "second d",
  ]);
  await expect(application).toHaveAccessibleDescription(
    "The keys of this page",
  );
  await expect(second.application).toHaveAccessibleDescription(
    "The keys of the second graph",
  );
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await tab(page, browserName);
  await expect(second.graph.getByText(/^Graph as text/)).toBeFocused();
  await tab(page, browserName);
  await expect(pageButton(page, "After")).toBeFocused();
  expect(errors).toEqual([]);
});

test("flyTo() from oncurrent moves the view also when a node that was hidden has given way", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, button } = await open(page, "keys-fly");
  await enter(page, browserName);
  await act(page, "Hide b, d, e and h");
  await expect(button).toHaveAccessibleName(named("f"));
  const { width, height } = (await drawing.boundingBox())!;
  await expect
    .poll(async () => {
      const at = (await spots(drawing, ["f"])).f;
      return at && Math.hypot(at.x - width / 2, at.y - height / 2) < 3;
    })
    .toBe(true);
});

test("a press on the drawing still reaches the page as mousedown and mouseup", async ({
  page,
}) => {
  const { drawing, button, home } = await open(page);
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    for (const type of ["mousedown", "mouseup"])
      document.addEventListener(type, () => seen.push(type));
  });
  await drawing.click({ position: home.a! });
  await expect(button).toBeFocused();
  expect(
    await page.evaluate(() => (window as unknown as { seen: string[] }).seen),
  ).toEqual(["mousedown", "mouseup"]);
});

test("in a window lower than the drawing the page scrolls to the node an arrow leads to", async ({
  page,
  browserName,
}) => {
  const { button } = await open(page);
  await page.setViewportSize({ width: 1280, height: 260 });
  await enter(page, browserName);
  for (const [key, id] of [
    ["ArrowDown", "h"],
    ["ArrowUp", "e"],
    ["ArrowUp", "b"],
  ] as const) {
    await press(page, key);
    await expect(button).toHaveAccessibleName(named(id));
    await expect(button).toBeInViewport({ ratio: 1 });
  }
});
