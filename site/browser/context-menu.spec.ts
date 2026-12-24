// What asks for a menu in a graph: a secondary click, a long press, the keys and the text. The menu itself is
// menu.spec.ts, and the text's buttons without a browser are src/lib/GraphView.test.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  settle,
  spots as spotsOf,
  watch,
  withoutWebGL2,
  type Rgb,
  type Spot,
} from "./page.ts";

const COLOURS = {
  a: [208, 0, 0],
  b: [0, 0, 208],
  c: [0, 160, 0],
  d: [208, 0, 208],
  e: [0, 160, 160],
} satisfies Record<string, Rgb>;

type Id = keyof typeof COLOURS;
const ALL: Id[] = ["a", "b", "c", "d", "e"];

const spots = (drawing: Locator) => spotsOf(drawing, COLOURS, ALL);

async function open(page: Page, query: string) {
  const { errors } = watch(page);
  await page.goto(`/?case=${query}`);
  const drawing = page.getByRole("img", { name: /^Menus: / });
  // The first picture alone can take five seconds on a loaded machine
  await expect
    .poll(async () => Object.keys(await spots(drawing)), { timeout: 15_000 })
    .toEqual(ALL);
  const home = (await spots(drawing)) as Record<Id, Spot>;
  // One place on each, in the drawing's pixels; the edge leads from a to b
  const places = {
    node: home.a,
    edge: { x: (home.a.x + home.b.x) / 2, y: (home.a.y + home.b.y) / 2 },
    background: { x: 20, y: 20 },
  };
  return { drawing, home, places, errors };
}

const list = (page: Page, name: "Events" | "Browser's menus") =>
  page.getByRole("list", { name }).getByRole("listitem");
const events = (page: Page) => list(page, "Events");
const menus = (page: Page) => list(page, "Browser's menus");

// The words before the place of each event
const told = async (page: Page) =>
  (await events(page).allTextContents()).map(
    (text) => text.trim().split(" at ")[0],
  );
const NAMES = { node: "node a", edge: "edge a>b", background: "background" };
const KINDS = ["node", "edge", "background"] as const;

// How far the place of the last event is from a point in the window; none is told as null
async function offBy(page: Page, { x, y }: Spot) {
  const last = (await events(page).allTextContents()).at(-1) ?? "";
  const at = / at (\S+) (\S+)\s*$/.exec(last);
  return at && Math.hypot(Number(at[1]) - x, Number(at[2]) - y);
}

async function inWindow(drawing: Locator, { x, y }: Spot): Promise<Spot> {
  const box = (await drawing.boundingBox())!;
  return { x: box.x + x, y: box.y + y };
}

test("a secondary click on a node, an edge and the background hands over the application's own and where it was in the window, and is no click", async ({
  page,
}) => {
  const { drawing, places, errors } = await open(page, "menu-heard");
  // So that the window's pixels are neither the page's nor the drawing's
  await page.evaluate(() => window.scrollTo(0, 60));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(60);
  for (const [index, kind] of KINDS.entries()) {
    await drawing.click({ button: "right", position: places[kind] });
    await expect
      .poll(() => told(page))
      .toEqual(KINDS.slice(0, index + 1).map((one) => NAMES[one]));
    const at = await inWindow(drawing, places[kind]);
    await expect.poll(() => offBy(page, at)).toBeLessThanOrEqual(1.5);
  }
  await expect(menus(page)).toHaveText(["kept", "kept", "kept"]);
  // A primary click is one still
  await drawing.click({ position: places.node });
  await expect
    .poll(() => told(page))
    .toEqual([...KINDS.map((kind) => NAMES[kind]), "click a"]);
  expect(errors).toEqual([]);
});

for (const kind of [...KINDS, "none"] as const) {
  test(`where the application listens to ${kind === "none" ? "none of them" : `the ${kind} alone`}, the browser's own menu opens on everything else`, async ({
    page,
  }) => {
    const { drawing, places } = await open(page, `menu-${kind}`);
    for (const one of KINDS)
      await drawing.click({ button: "right", position: places[one] });
    await expect(menus(page)).toHaveText(
      KINDS.map((one) => (one === kind ? "kept" : "browser")),
    );
    await expect
      .poll(() => told(page))
      .toEqual(kind === "none" ? [] : [NAMES[kind]]);
  });
}

for (const kind of ["node", "background"] as const) {
  test(`a secondary press on ${kind === "node" ? "a node" : "the background"} that moves neither drags nor pans, nor does the pointer after it`, async ({
    page,
  }) => {
    const { drawing, home, places } = await open(page, "menu-heard");
    const { x, y } = await inWindow(drawing, places[kind]);
    await page.mouse.move(x, y);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(x + 1, y + 1);
    await page.mouse.move(x + 50, y + 40, { steps: 5 });
    await page.mouse.up({ button: "right" });
    await page.mouse.move(x + 90, y + 60, { steps: 5 });
    await expect(menus(page)).toHaveText(["kept"]);
    // Away from the nodes, whose border shows the pointer
    await page.mouse.move(1, 1);
    await settle(page);
    await expect.poll(() => spots(drawing)).toEqual(home);
    await expect(events(page).filter({ hasText: "click" })).toHaveCount(0);
  });
}

// On a Mac, Ctrl with the primary button: events are made, since no other system has them
test("a primary press by which the browser asks for a menu is no click, and the next one is", async ({
  page,
}) => {
  const { drawing, places } = await open(page, "menu-heard");
  await drawing.evaluate((element, { x, y }) => {
    const { left, top } = element.getBoundingClientRect();
    const at = { clientX: left + x, clientY: top + y };
    const target = document.elementFromPoint(at.clientX, at.clientY)!;
    const init = { ...at, ctrlKey: true, bubbles: true, cancelable: true };
    const pointer = { ...init, pointerId: 1, pointerType: "mouse" };
    target.dispatchEvent(new PointerEvent("pointerdown", pointer));
    target.dispatchEvent(new MouseEvent("mousedown", init));
    target.dispatchEvent(new MouseEvent("contextmenu", init));
    target.dispatchEvent(new PointerEvent("pointerup", pointer));
    target.dispatchEvent(new MouseEvent("mouseup", init));
  }, places.node);
  await expect(menus(page)).toHaveText(["kept"]);
  await settle(page);
  await expect.poll(() => told(page)).toEqual(["node a"]);
  await drawing.click({ position: places.edge });
  await drawing.click({ position: places.node });
  await expect.poll(() => told(page)).toEqual(["node a", "click a"]);
});

for (const [query, kind] of [
  ["menu-heard", "node"],
  ["menu-heard", "background"],
  ["menu-none", "node"],
  ["menu-none", "background"],
] as const) {
  test(`on ${query}, a primary press on the ${kind} by which the browser asks for a menu moves nothing, nor does the pointer after it`, async ({
    page,
  }) => {
    const { drawing, home, places } = await open(page, query);
    await drawing.evaluate((element, { x, y }) => {
      const { left, top } = element.getBoundingClientRect();
      const target = document.elementFromPoint(left + x, top + y)!;
      const init = (far: number) => ({
        clientX: left + x + far,
        clientY: top + y + far,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: "mouse",
      });
      target.dispatchEvent(new PointerEvent("pointerdown", init(0)));
      target.dispatchEvent(new MouseEvent("mousedown", init(0)));
      target.dispatchEvent(new MouseEvent("contextmenu", init(0)));
      // The browser's own menu may take the pointer's end
      for (const far of [1, 15, 30, 40])
        target.dispatchEvent(new PointerEvent("pointermove", init(far)));
    }, places[kind]);
    await expect(menus(page)).toHaveText([
      query === "menu-none" ? "browser" : "kept",
    ]);
    await page.mouse.move(1, 1);
    await settle(page);
    await expect.poll(() => spots(drawing)).toEqual(home);
  });
}

// Fingers on the drawing. Not every engine has touch events to make on a desktop, so they are plain ones with the fields
// of those, beside the pointer events a browser sends with them. The page's time stands still but for `runFor`
async function fingers(page: Page, query = "menu-heard") {
  await page.clock.install();
  const opened = await open(page, query);
  const { drawing } = opened;
  await page.clock.pauseAt(Date.now() + 60_000);
  const fire = (
    kind: "start" | "move" | "end",
    down: Spot[],
    of: Spot = down.at(-1)!,
  ) =>
    drawing.evaluate(
      (element, { kind, down, of }) => {
        const { left, top } = element.getBoundingClientRect();
        const target = element.querySelector(".sigma-mouse")!;
        const at = ({ x, y }: { x: number; y: number }) => ({
          clientX: left + x,
          clientY: top + y,
        });
        const name = { start: "down", move: "move", end: "up" }[kind];
        target.dispatchEvent(
          new PointerEvent(`pointer${name}`, {
            ...at(of),
            pointerType: "touch",
            pointerId: 10 + Math.max(0, down.length - 1),
            isPrimary: down.length < 2,
            bubbles: true,
            cancelable: true,
          }),
        );
        const touches = down.map((one, identifier) => ({
          identifier,
          target,
          ...at(one),
        }));
        const event = new Event(`touch${kind}`, {
          bubbles: true,
          cancelable: true,
        });
        const changedTouches = [{ identifier: 0, target, ...at(of) }];
        Object.assign(event, {
          touches,
          targetTouches: touches,
          changedTouches,
        });
        target.dispatchEvent(event);
      },
      { kind, down, of },
    );
  return {
    ...opened,
    down: (...at: Spot[]) => fire("start", at),
    move: (...at: Spot[]) => fire("move", at),
    up: (from: Spot) => fire("end", [], from),
    // As a browser on a touch screen may ask for its menu
    asks: (at: Spot) =>
      drawing.evaluate((element, { x, y }) => {
        const { left, top } = element.getBoundingClientRect();
        element.querySelector(".sigma-mouse")!.dispatchEvent(
          new MouseEvent("contextmenu", {
            clientX: left + x,
            clientY: top + y,
            bubbles: true,
            cancelable: true,
          }),
        );
      }, at),
    wait: (time: number) => page.clock.runFor(time),
  };
}

const by = ({ x, y }: Spot, dx: number, dy = 0): Spot => ({
  x: x + dx,
  y: y + dy,
});

for (const kind of KINDS) {
  test(`a long press on the ${kind} asks for its menu while the finger is still down, and is no click; the next tap is one`, async ({
    page,
  }) => {
    const { drawing, home, places, down, up, wait, errors } =
      await fingers(page);
    const at = places[kind];
    await down(at);
    await wait(300);
    await expect(events(page)).toHaveCount(0);
    await wait(400);
    await expect.poll(() => told(page)).toEqual([NAMES[kind]]);
    const inside = await inWindow(drawing, at);
    await expect.poll(() => offBy(page, inside)).toBeLessThanOrEqual(1.5);
    await wait(1000);
    await up(at);
    await wait(1000);
    await expect.poll(() => told(page)).toEqual([NAMES[kind]]);
    // To a pixel: an edge that is darkened under the finger takes one from a node's colour
    await expect
      .poll(async () => {
        const now = await spots(drawing);
        return Object.entries(home).filter(([id, at]) => {
          const is = now[id as keyof typeof now];
          return !is || Math.hypot(is.x - at.x, is.y - at.y) > 1.5;
        });
      })
      .toEqual([]);
    await down(places.node);
    await wait(50);
    await up(places.node);
    await expect.poll(() => told(page)).toEqual([NAMES[kind], "click a"]);
    expect(errors).toEqual([]);
  });
}

for (const kind of ["node", "background"] as const) {
  test(`a finger that goes on after a long press on the ${kind} drags nothing and moves no view, and the next one does`, async ({
    page,
  }) => {
    const { drawing, home, places, down, move, up, wait } = await fingers(page);
    const at = places[kind];
    const drag = async () => {
      for (const far of [1, 20, 40, 60]) {
        await move(by(at, far, far / 2));
        await wait(20);
      }
      await up(by(at, 60, 30));
      await wait(1000);
    };
    await down(at);
    await wait(700);
    await drag();
    await expect.poll(() => told(page)).toEqual([NAMES[kind]]);
    await expect.poll(() => spots(drawing)).toEqual(home);
    await down(at);
    await wait(50);
    await drag();
    await expect
      .poll(async () => ((await spots(drawing)).a?.x ?? 0) - home.a.x)
      .toBeGreaterThan(40);
    await expect.poll(() => told(page)).toEqual([NAMES[kind]]);
  });
}

for (const kind of ["node", "background"] as const) {
  test(`a finger that trembles on the ${kind} before its long press, and goes on after it, moves nothing`, async ({
    page,
  }) => {
    const { drawing, home, places, down, move, up, wait } = await fingers(page);
    const at = places[kind];
    await down(at);
    for (const [dx, dy] of [
      [2, 1],
      [5, 3],
      [6, 4],
    ]) {
      await wait(50);
      await move(by(at, dx, dy));
    }
    await wait(600);
    await expect.poll(() => told(page)).toEqual([NAMES[kind]]);
    await expect.poll(() => spots(drawing)).toEqual(home);
    for (const far of [20, 40, 60]) {
      await move(by(at, far, far / 2));
      await wait(20);
    }
    await up(by(at, 60, 30));
    await wait(1000);
    await expect.poll(() => spots(drawing)).toEqual(home);
    await expect.poll(() => told(page)).toEqual([NAMES[kind]]);
  });

  test(`a finger that goes further than one that trembles takes the ${kind} along before the half second is over`, async ({
    page,
  }) => {
    const { drawing, home, places, down, move, up, wait } = await fingers(page);
    const at = places[kind];
    await down(at);
    await wait(50);
    await move(by(at, 30, 15));
    await wait(20);
    await move(by(at, 60, 30));
    await wait(20);
    await up(by(at, 60, 30));
    await wait(1000);
    await expect
      .poll(async () => ((await spots(drawing)).a?.x ?? 0) - home.a.x)
      .toBeGreaterThan(20);
  });
}

for (const [when, first, then] of [
  ["before", 400, 600],
  ["after", 700, 300],
] as const) {
  test(`where the browser asks for its menu ${when} the half second of a long press is over, the application hears of it once and the browser's stays away`, async ({
    page,
  }) => {
    const { places, down, up, asks, wait } = await fingers(page);
    await down(places.node);
    await wait(first);
    await asks(places.node);
    await wait(then);
    await up(places.node);
    await wait(1000);
    await expect(menus(page)).toHaveText(["kept"]);
    await expect.poll(() => told(page)).toEqual(["node a"]);
  });
}

test("a finger that moves, one that is lifted early and two fingers are no long press; one that trembles is", async ({
  page,
}) => {
  const { places, down, move, up, wait } = await fingers(page);
  const at = places.background;
  await down(at);
  await wait(100);
  await move(by(at, 20));
  await move(by(at, 40));
  await wait(1000);
  await up(by(at, 40));
  await wait(1000);
  await expect(events(page)).toHaveCount(0);

  await down(at);
  await wait(300);
  await up(at);
  await wait(1000);
  await expect.poll(() => told(page)).toEqual(["background click"]);

  await down(at);
  await wait(100);
  await down(at, by(at, 100));
  await wait(1000);
  await up(at);
  await wait(1000);
  await expect(events(page).filter({ hasText: " at " })).toHaveCount(0);

  await down(at);
  await wait(100);
  await move(by(at, 2, 1));
  await wait(600);
  await expect(events(page).filter({ hasText: " at " })).toHaveCount(1);
});

test("where the application listens to no menu, a long press on a node is a click as before", async ({
  page,
}) => {
  const { places, down, up, wait } = await fingers(page, "menu-none");
  await down(places.node);
  await wait(1000);
  await up(places.node);
  await expect.poll(() => told(page)).toEqual(["click a"]);
});

test("a graph that is taken away during a long press asks for nothing more", async ({
  page,
}) => {
  const { drawing, places, down, up, wait, errors } = await fingers(page);
  await down(places.node);
  await wait(700);
  await up(places.node);
  await expect.poll(() => told(page)).toEqual(["node a"]);
  await wait(1000);
  await down(places.node);
  await wait(200);
  await page
    .getByRole("button", { name: "Take the graph away" })
    .dispatchEvent("click");
  await expect(drawing).toHaveCount(0);
  await wait(1000);
  await expect.poll(() => told(page)).toEqual(["node a"]);
  expect(errors).toEqual([]);
});

// The button over the current node; from wherever the focus arrives, to the first one
async function toFirst(page: Page) {
  const button = page.getByRole("application").getByRole("button");
  await button.focus();
  for (const key of ["ArrowUp", "ArrowLeft", "ArrowLeft"])
    await page.keyboard.press(key);
  await expect(button).toHaveAccessibleName("Node a");
  return button;
}

// How far the place of the last event is from the middle of an element
async function fromMiddle(page: Page, element: Locator) {
  const box = (await element.boundingBox())!;
  return offBy(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
}

for (const key of ["ContextMenu", "Shift+F10"]) {
  test(`${key} asks for the current node's menu, at the node`, async ({
    page,
  }) => {
    const { errors } = await open(page, "menu-heard");
    const button = await toFirst(page);
    await page.keyboard.press(key);
    await settle(page);
    await expect.poll(() => told(page)).toEqual(["node a"]);
    // Within the node, whose radius is 20 px
    await expect.poll(() => fromMiddle(page, button)).toBeLessThanOrEqual(30);
    // The key and, in a browser that sends it, its event
    await expect(menus(page).filter({ hasText: "browser" })).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

// The event of the browser comes while the key is down on some systems, and after it on others
for (const order of [
  ["keydown", "contextmenu", "keyup"],
  ["keydown", "keyup", "contextmenu"],
]) {
  test(`with a browser that sends ${order.join(", ")}, a key asks once each time, and the browser's menu stays away`, async ({
    page,
  }) => {
    await open(page, "menu-heard");
    const button = await toFirst(page);
    const strike = () =>
      button.evaluate((element, types) => {
        const { left, top } = element.getBoundingClientRect();
        for (const type of types)
          element.dispatchEvent(
            type === "contextmenu"
              ? new MouseEvent(type, {
                  clientX: left,
                  clientY: top,
                  bubbles: true,
                  cancelable: true,
                })
              : new KeyboardEvent(type, {
                  key: "ContextMenu",
                  bubbles: true,
                  cancelable: true,
                }),
          );
      }, order);
    await strike();
    await settle(page);
    await expect.poll(() => told(page)).toEqual(["node a"]);
    await strike();
    await settle(page);
    await expect.poll(() => told(page)).toEqual(["node a", "node a"]);
    await expect(menus(page).filter({ hasText: "browser" })).toHaveCount(0);
  });
}

test("without a listener for a node's menu the keys and the browser's event are left to the browser", async ({
  page,
}) => {
  await open(page, "menu-background");
  const button = await toFirst(page);
  // Made by script: a real key may open the browser's own menu, which takes the keys that follow
  await button.evaluate((element) => {
    for (const init of [{ key: "ContextMenu" }, { key: "F10", shiftKey: true }])
      element.dispatchEvent(
        new KeyboardEvent("keydown", {
          ...init,
          bubbles: true,
          cancelable: true,
        }),
      );
    element.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
    );
  });
  await expect(menus(page)).toHaveText([
    "ContextMenu browser",
    "F10 browser",
    "browser",
  ]);
  await expect(events(page)).toHaveCount(0);
});

const menuOf = (page: Page, name: string) =>
  page.getByRole("menu", { name: `What to do with ${name}`, exact: true });

test("with the package's menu a secondary click opens it at the pointer, letting go chooses nothing, and one elsewhere opens the other's", async ({
  page,
}) => {
  const { drawing, places, errors } = await open(page, "menu");
  await drawing.click({ button: "right", position: places.node });
  await expect(menuOf(page, "node a")).toBeVisible();
  const at = await inWindow(drawing, places.node);
  await expect
    .poll(async () => {
      const box = (await menuOf(page, "node a").boundingBox())!;
      return Math.hypot(box.x - at.x, box.y - at.y);
    })
    .toBeLessThanOrEqual(12);
  await settle(page);
  await expect.poll(() => told(page)).toEqual(["node a"]);
  await expect(page.getByRole("menuitem").first()).toBeFocused();

  await drawing.click({ button: "right", position: places.background });
  await expect(menuOf(page, "background")).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(1);
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.getByRole("menuitem", { name: "Copy" }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect
    .poll(() => told(page))
    .toEqual(["node a", "background", "Copy background"]);
  expect(errors).toEqual([]);
});

test("the view that a menu was opened over stays when it closes, also where the last node is out of it", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { drawing, places } = await open(page, "menu");
  await drawing.click({ position: places.node });
  await expect.poll(() => told(page)).toEqual(["click a"]);
  const box = (await drawing.boundingBox())!;
  // Towards the corner that is furthest from the node
  await page.mouse.move(box.x + box.width - 5, box.y + box.height - 5);
  // As often as takes the node out of view in every engine: a graph that is whole is not enlarged
  for (let i = 0; i < 12; i += 1) await page.mouse.wheel(0, -400);
  await expect
    .poll(async () => Object.keys(await spots(drawing)))
    .not.toContain("a");
  await settle(page);
  const before = await atRest(page, () => spots(drawing));
  await drawing.click({ button: "right", position: places.background });
  await expect(menuOf(page, "background")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.getByRole("application").getByRole("button")).toBeFocused();
  await settle(page);
  expect(await atRest(page, () => spots(drawing))).toEqual(before);
});

test("a scroll of the page closes the menu of a node and goes on", async ({
  page,
}) => {
  const { drawing, places } = await open(page, "menu");
  await drawing.click({ button: "right", position: places.node });
  await expect(menuOf(page, "node a")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect(page.getByRole("menu")).toHaveCount(0);
  await settle(page);
  // Longer than the page would scroll to a node the keyboard goes to
  await page.evaluate(() => new Promise((done) => setTimeout(done, 700)));
  expect(await page.evaluate(() => window.scrollY)).toBe(500);
});

test("a key that is held on a node's button in the text opens its menu and chooses nothing", async ({
  page,
}) => {
  await withoutWebGL2(page);
  await page.goto("/?case=menu");
  const own = page
    .getByRole("button", { name: "Node b" })
    .and(page.locator("[aria-haspopup=menu]"));
  await own.focus();
  for (let i = 0; i < 6; i += 1) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(menuOf(page, "node b")).toBeVisible();
  await expect.poll(() => told(page)).toEqual(["node b"]);
  // Held in the menu it chooses once, and does not press the button that has the focus then
  for (const key of ["Enter", "Space"]) {
    if ((await page.getByRole("menu").count()) === 0) await own.press("Enter");
    await expect(menuOf(page, "node b")).toBeVisible();
    for (let i = 0; i < 6; i += 1) await page.keyboard.down(key);
    await page.keyboard.up(key);
    await settle(page);
    await expect(page.getByRole("menu")).toHaveCount(0);
  }
  await expect
    .poll(() => told(page))
    .toEqual(["node b", "Expand node b", "node b", "Expand node b"]);
});

for (const key of ["Enter", "Space"]) {
  test(`by the keyboard alone, ${key} chooses from a node's menu, and the focus is back on the node, which is not clicked`, async ({
    page,
  }) => {
    const { errors } = await open(page, "menu");
    const button = await toFirst(page);
    await page.keyboard.press("ContextMenu");
    await expect(menuOf(page, "node a")).toBeVisible();
    await expect(page.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press(key);
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(button).toBeFocused();
    await settle(page);
    await expect.poll(() => told(page)).toEqual(["node a", "Expand node a"]);
    // The keys act on the node as before
    await page.keyboard.press("Space");
    await expect
      .poll(() => told(page))
      .toEqual(["node a", "Expand node a", "click a"]);
    expect(errors).toEqual([]);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`without a drawing, in the ${colorScheme} colour scheme, a node's button in the text opens its menu below itself and gets the focus back`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await withoutWebGL2(page);
    const { errors } = watch(page);
    await page.goto("/?case=menu");
    // Whatever its words are, it says that it opens a menu
    const own = page
      .getByRole("button", { name: "Node b" })
      .and(page.locator("[aria-haspopup=menu]"));
    await expect(own).toHaveCount(1);
    await own.press("Enter");
    const menu = menuOf(page, "node b");
    await expect(menu).toBeVisible();
    await expect
      .poll(async () => {
        const from = (await own.boundingBox())!;
        const box = (await menu.boundingBox())!;
        return Math.abs(box.y - from.y - from.height);
      })
      .toBeLessThanOrEqual(12);
    await expect
      .poll(async () => (await own.boundingBox())!.height)
      .toBeGreaterThanOrEqual(24);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(own).toBeFocused();
    await expect.poll(() => told(page)).toEqual(["node b"]);
    expect(errors).toEqual([]);
  });
}

test.describe("with a touch screen", () => {
  test.use({ hasTouch: true });

  test("a tap on the drawing closes the menu", async ({ page }) => {
    const { drawing, places } = await open(page, "menu");
    await toFirst(page);
    await page.keyboard.press("ContextMenu");
    await expect(menuOf(page, "node a")).toBeVisible();
    await drawing.tap({ position: places.background });
    await expect(page.getByRole("menu")).toHaveCount(0);
  });
});
