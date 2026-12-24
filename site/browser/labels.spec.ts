// The labels as a browser draws them: its text, its fonts, its pixels, and what lies over what. Which labels show, and in
// which order they are drawn, is for the unit tests (src/lib/label-choice.test.ts, src/lib/labels.test.ts).
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  drag,
  frames,
  hold,
  like,
  picture,
  release,
  settle,
  slowClockAndFrames,
  spots as spotsOf,
  watch,
  type Picture,
  type Rgb,
  type Spot,
} from "./page.ts";

const COLOURS = {
  n0: [0, 0, 208],
  n1: [0, 160, 0],
  n20: [208, 0, 208],
  added: [0, 160, 160],
} satisfies Record<string, Rgb>;
type Id = keyof typeof COLOURS;

const spots = (drawing: Locator, ids: Id[]) => spotsOf(drawing, COLOURS, ids);

// The labels' colour on these pages, #ff6600, also where thin strokes mix it with white; nothing else is orange
const orange = ([r, g, b]: Rgb) => r > 200 && g - b > 40;

const ink = async (drawing: Locator) =>
  (await picture(drawing)).find(orange).count;

// How many orange pixels there are close beside a node: by default right and left of it, or at one side (1 or -1)
function beside(shown: Picture, { x, y }: Spot, sides = [-1, 1]) {
  let count = 0;
  for (let dy = -7; dy <= 7; dy += 1)
    for (let dx = 8; dx < 60; dx += 1)
      for (const side of sides)
        if (orange(shown.at(x + side * dx, y + dy))) count += 1;
  return count;
}

async function open(page: Page, query: string) {
  const { errors, violations } = watch(page);
  await page.goto(`/?case=labels-${query}`);
  const drawing = page.getByRole("img", { name: /^Labels: / });
  await expect(drawing.locator("canvas").first()).toBeAttached();
  await settle(page);
  // Read before the first screenshot, which in WebKit raises a violation of its own
  await expect.poll(violations).toEqual([]);
  // A canvas has no role; the labels' one is hidden from assistive technology
  const canvas = drawing.locator("canvas.skg-labels");
  return { drawing, canvas, errors };
}

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
// Without the pointer, which stays where it is
const act = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).dispatchEvent("click");

// The share of the ink that differs between what is drawn and the page's own picture of the text, by one fillText with
// the drawing's font and colours. The label may begin at any part of a pixel, so the picture is made at several such
// starts, and the closest counts: along the line at each hundredth, as WebKit moves each letter by itself to the next
// part of a pixel that it knows, and a start a little aside gives other gaps. Read from the labels' canvas and with as
// many pixels as it has: a screenshot is scaled to one pixel for each of the page's
async function unlike(canvas: Locator, text: string) {
  return canvas.evaluate((labels: HTMLCanvasElement, text) => {
    // On a page from left to right a label has the direction of its own letters
    const direction = /^[\u0590-\u06ff]/.test(text) ? "rtl" : "ltr";
    const element = labels.parentElement!;
    const { fontStyle, fontWeight, fontSize, fontFamily, color } =
      getComputedStyle(element);
    const ground = getComputedStyle(element).backgroundColor;
    type Shade = { width: number; height: number; at: number[] };
    // How far each pixel is from the ground, and the box around those that are
    const shade = ({ data, width, height }: ImageData): Shade => {
      const from = [...data.slice(0, 3)];
      const far = Array.from({ length: width * height }, (_, i) =>
        Math.max(...from.map((value, c) => Math.abs(data[i * 4 + c] - value))),
      );
      const xs: number[] = [];
      const ys: number[] = [];
      far.forEach((value, i) => {
        if (value < 40) return;
        xs.push(i % width);
        ys.push(Math.floor(i / width));
      });
      const [left, top] = [Math.min(...xs) - 2, Math.min(...ys) - 2];
      const [w, h] = [Math.max(...xs) - left + 3, Math.max(...ys) - top + 3];
      return {
        width: w,
        height: h,
        at: Array.from(
          { length: w * h },
          (_, i) =>
            far[(top + Math.floor(i / w)) * width + left + (i % w)] ?? 0,
        ),
      };
    };
    const context = (width: number, height: number) =>
      new OffscreenCanvas(width, height).getContext("2d", {
        willReadFrequently: true,
      })!;
    const { width, height } = labels;
    const seen = context(width, height);
    seen.fillStyle = ground;
    seen.fillRect(0, 0, width, height);
    seen.drawImage(labels, 0, 0);
    const drawn = shade(seen.getImageData(0, 0, width, height));
    const ratio = width / labels.clientWidth;
    const [wide, high] = [400 * ratio, 100 * ratio];
    const own = context(wide, high);
    const differs = (x: number, y: number) => {
      own.setTransform(ratio, 0, 0, ratio, 0, 0);
      own.fillStyle = ground;
      own.fillRect(0, 0, 400, 100);
      own.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
      own.fillStyle = color;
      own.textAlign = "left";
      own.direction = direction;
      own.textBaseline = "middle";
      own.fillText(text, 50 + x, 50 + y);
      const wanted = shade(own.getImageData(0, 0, wide, high));
      const [width, height] = [
        Math.max(wanted.width, drawn.width),
        Math.max(wanted.height, drawn.height),
      ];
      let [apart, all] = [0, 0];
      for (let row = 0; row < height; row += 1)
        for (let column = 0; column < width; column += 1) {
          const [a, b] = [wanted, drawn].map((it) =>
            row < it.height && column < it.width
              ? it.at[row * it.width + column]
              : 0,
          );
          apart += Math.abs(a - b);
          all += a;
        }
      return apart / all;
    };
    const rows = [0, 0.25, 0.5, 0.75].map((y) => ({
      y,
      apart: Math.min(...[0, 0.25, 0.5, 0.75].map((x) => differs(x, y))),
    }));
    const { y } = rows.reduce((a, b) => (b.apart < a.apart ? b : a));
    return Math.min(
      ...Array.from({ length: 100 }, (_, i) => differs(i / 100, y)),
    );
  }, text);
}

// Given the characters one by one a browser joins no Arabic letters or ligatures, orders nothing from right to left and
// sets no Thai or Devanagari marks. In Greek, Cyrillic, Japanese and Korean it looks the same, and in Chromium and
// Firefox with a combining accent: there the test proves the label and its font
const TEXTS = {
  arabic: "القلب البشري",
  "arabic-number": "القلب (12)",
  hebrew: "לב האדם",
  // The full stop is at the left end
  "hebrew-stop": "לב האדם.",
  devanagari: "हृदय और क्षेत्र",
  thai: "หัวใจที่นี่",
  japanese: "心臓の働き",
  korean: "심장과 폐",
  greek: "Καρδιά και πνεύμονας",
  cyrillic: "Сердце и лёгкие",
  german: "Auflage der Hoffläche",
  accent: "Cafe\u0301 re\u0301sume\u0301",
  emoji: "Herz 👩‍⚕️ 🫀",
};
for (const [name, text] of Object.entries(TEXTS))
  test(`the browser is given the whole string of a label: ${name}`, async ({
    page,
  }) => {
    const { canvas, errors } = await open(page, `text-${name}`);
    await expect(canvas).toHaveCount(1);
    await expect.poll(() => unlike(canvas, text)).toBeLessThan(0.1);
    expect(errors).toEqual([]);
  });

test("of a crowd some labels show, and that of the node under the pointer while it is there", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "crowd");
  const covered = async () => {
    const shown = await picture(drawing);
    return shown.find(orange).count / (shown.width * shown.height);
  };
  await expect.poll(covered).toBeGreaterThan(0.001);
  await expect.poll(covered).toBeLessThan(0.05);
  const before = await atRest(page, () => ink(drawing));
  // Right below the first, which has the most edges and so its label
  const { n0, n20 } = await spots(drawing, ["n0", "n20"]);
  const labelled = async () => {
    const shown = await picture(drawing);
    return [n0!, n20!].map((at) => beside(shown, at) > 30);
  };
  await expect.poll(labelled).toEqual([true, false]);
  await drawing.hover({ position: n20! });
  await expect.poll(async () => (await labelled())[1]).toBe(true);
  await drawing.hover({ position: { x: 3, y: 3 } });
  await expect.poll(() => ink(drawing)).toBe(before);
  expect(errors).toEqual([]);
});

test("the node the keyboard is on has its whole label, under the focus ring", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "long");
  await expect.poll(() => ink(drawing)).toBeGreaterThan(100);
  // Two lines while it is cut, more for all of it
  const height = async () => (await picture(drawing)).find(orange).height;
  await expect.poll(height).toBeLessThan(45);
  await page.getByRole("application").getByRole("button").focus();
  // From the middle of the drawing to the node with the label
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(height).toBeGreaterThan(70);
  // Right of the node the ring's two colours, 5 to 9 pixels from it, are whole over the label's plate
  const ring = async () => {
    const shown = await picture(drawing);
    const { n0 } = await spots(drawing, ["n0"]);
    return Array.from({ length: 12 }, (_, i) =>
      shown.at(n0!.x + 8 + i, n0!.y),
    ).filter(like([0, 0, 0])).length;
  };
  await expect.poll(ring).toBeGreaterThanOrEqual(1);
  await page.getByRole("application").getByRole("button").blur();
  await expect.poll(height).toBeLessThan(45);
  expect(errors).toEqual([]);
});

test("a muted node loses its label, a selected one keeps it", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "grow");
  const first = async () => {
    const shown = await picture(drawing);
    return shown.find(orange).count;
  };
  await expect.poll(first).toBeGreaterThan(30);
  // The last one is a child of One, whose label stays; Zero is muted
  const both = await atRest(page, first);
  await press(page, "Spotlight the last");
  await expect.poll(first).toBeLessThan(both - 20);
  const one = await atRest(page, first);
  await press(page, "Select the first");
  await expect.poll(first).toBeGreaterThan(one + 20);
  expect(errors).toEqual([]);
});

// Where the label of the edge under the pointer is, with the pointer at `on`: its middle is there
async function expectLabelAt(page: Page, drawing: Locator, on: Spot) {
  await drawing.hover({ position: on });
  await expect
    .poll(async () => {
      const { count, left, top, width, height } = (await picture(drawing)).find(
        orange,
      );
      return (
        count > 30 &&
        Math.abs(left + width / 2 - on.x) < 6 &&
        Math.abs(top + height / 2 - on.y) < 6
      );
    })
    .toBe(true);
}
const isEdge = like([153, 153, 153]);

for (const kind of ["curve", "parallel"])
  test(`the label of an edge under the pointer lies on its line: ${kind}`, async ({
    page,
  }) => {
    const { drawing, errors } = await open(page, kind);
    await expect
      .poll(async () => Object.keys(await spots(drawing, ["n0", "n1"])))
      .toEqual(["n0", "n1"]);
    const { n0, n1 } = await spots(drawing, ["n0", "n1"]);
    // Where the edge crosses the column in the middle between the nodes, the first of two
    const shown = await picture(drawing);
    const x = (n0!.x + n1!.x) / 2;
    const rows = Array.from({ length: shown.height }, (_, y) => y).filter((y) =>
      isEdge(shown.at(x, y)),
    );
    const first = rows.filter((y) => y < rows[0] + 10);
    const last = rows.filter((y) => y > rows.at(-1)! - 10);
    const lines = [first, last].map((of) => of[Math.floor(of.length / 2)]);
    // Only one of the two has a label, and which of them is above is the drawing library's
    let found = 0;
    for (const y of new Set(lines)) {
      expect(Math.abs(y - n0!.y)).toBeGreaterThan(10);
      await drawing.hover({ position: { x, y } });
      await settle(page);
      await settle(page);
      if ((await ink(drawing)) < 30) continue;
      found += 1;
      await expectLabelAt(page, drawing, { x, y });
    }
    expect(found).toBe(1);
    expect(errors).toEqual([]);
  });

test("the label of a loop under the pointer lies on its tip", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "loop");
  await expect
    .poll(async () => Object.keys(await spots(drawing, ["n0"])))
    .toEqual(["n0"]);
  const { n0 } = await spots(drawing, ["n0"]);
  // The last of the loop on the way up and to the right
  const shown = await picture(drawing);
  const along = Array.from({ length: 100 }, (_, i) => i).filter((i) =>
    isEdge(shown.at(n0!.x + i, n0!.y - i)),
  );
  const tip = along.at(-1)! - 2;
  expect(tip).toBeGreaterThan(20);
  await expectLabelAt(page, drawing, { x: n0!.x + tip, y: n0!.y - tip });
  expect(errors).toEqual([]);
});

test("a node that is dropped where its label has room has it from then on", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "drop");
  const labelled = async () => {
    const shown = await picture(drawing);
    const at = await spots(drawing, ["n0", "n1"]);
    return [at.n0, at.n1].map((spot) => !!spot && beside(shown, spot) > 30);
  };
  await expect.poll(async () => (await labelled())[0]).toBe(true);
  const { n1 } = await spots(drawing, ["n1"]);
  await drag(page, drawing, { x: 0, y: 100 }, n1);
  await page.mouse.move(2, 2);
  await expect.poll(labelled).toEqual([true, true]);
  expect(errors).toEqual([]);
});

test("a label lies over the nodes and leaves the pointer to them, and assistive technology hears nothing of it", async ({
  page,
}) => {
  const { drawing, canvas, errors } = await open(page, "pair");
  const { n1 } = await spots(drawing, ["n1"]);
  await press(page, "Select the first");
  await expect.poll(() => ink(drawing)).toBeGreaterThan(30);
  // Within the second node, whose radius is 10 px there
  const over = async () => {
    const shown = await picture(drawing);
    let count = 0;
    for (let y = -5; y <= 5; y += 1)
      for (let x = -6; x <= 6; x += 1)
        if (orange(shown.at(n1!.x + x, n1!.y + y))) count += 1;
    return count;
  };
  await expect.poll(over).toBeGreaterThan(10);
  await drawing.click({ position: n1! });
  await expect(
    page.getByRole("list", { name: "Events" }).getByRole("listitem"),
  ).toHaveText(["click n1"]);
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toHaveAttribute("aria-hidden", "true");
  await expect(canvas).toHaveCSS("pointer-events", "none");
  expect(errors).toEqual([]);
});

test("what is under two fingers stays there while they turn and close, and the graph does not turn", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "curve");
  await expect
    .poll(async () => Object.keys(await spots(drawing, ["n0", "n1"])))
    .toEqual(["n0", "n1"]);
  // The fingers are around the node on the left, far from the middle of the drawing
  const before = await spots(drawing, ["n0", "n1"]);
  // Not every engine has touch events to make on a desktop, so they are plain ones with the fields of those
  await drawing.evaluate(async (element, { x, y }) => {
    const { left, top } = element.getBoundingClientRect();
    const target = element.querySelector(".sigma-mouse")!;
    const fire = (type: string, touches: object[], changed = touches) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, {
        touches,
        targetTouches: touches,
        changedTouches: changed,
      });
      target.dispatchEvent(event);
    };
    const pair = (angle: number, apart: number) =>
      [0, Math.PI].map((half, identifier) => ({
        identifier,
        clientX: left + x + apart * Math.cos(half + angle),
        clientY: top + y + apart * Math.sin(half + angle),
      }));
    fire("touchstart", pair(0, 50));
    for (let step = 1; step <= 10; step += 1) {
      fire("touchmove", pair(step * 0.05, 50 - 2 * step));
      await new Promise(requestAnimationFrame);
    }
    fire("touchend", [], pair(0.5, 30));
  }, before.n0);
  await atRest(page, () => spots(drawing, ["n0", "n1"]));
  const { n0, n1 } = await spots(drawing, ["n0", "n1"]);
  expect(Math.hypot(n0!.x - before.n0!.x, n0!.y - before.n0!.y)).toBeLessThan(
    3,
  );
  // It is further away, and level as before
  expect(n1!.x - n0!.x).toBeLessThan(0.8 * (before.n1!.x - before.n0!.x));
  expect(Math.abs(n1!.y - n0!.y)).toBeLessThan(3);
  expect(errors).toEqual([]);
});

test("a label that runs under the package's buttons does not show through them", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "long");
  await press(page, "Select the first");
  await expect
    .poll(async () => (await picture(drawing)).find(orange).width)
    .toBeGreaterThan(150);
  const button = page.getByRole("button", { name: "Closer", exact: true });
  const over = (await drawing.boundingBox())!;
  const box = (await button.boundingBox())!;
  // The view is moved by hand, three quarters of its width and half of its height: the node ends up left of the button
  await page.getByRole("application").getByRole("button").focus();
  for (const key of ["Left", "Left", "Left", "Down", "Down"])
    await page.keyboard.press(`Shift+Arrow${key}`);
  await atRest(page, () => ink(drawing));
  // Left of it there is the label, in it there is none
  const around = async () => {
    const shown = await picture(drawing);
    const [left, top] = [box.x - over.x, box.y - over.y];
    const count = (from: number, to: number) => {
      let found = 0;
      for (let y = top + 2; y < top + box.height - 2; y += 1)
        for (let x = from; x < to; x += 1)
          if (orange(shown.at(x, y))) found += 1;
      return found;
    };
    return {
      beside: count(left - 40, left - 2) > 20,
      through: count(left + 1, left + box.width - 1),
    };
  };
  await expect.poll(around).toEqual({ beside: true, through: 0 });
  expect(errors).toEqual([]);
});

test("another font size of the page is followed at once, with nothing else changed", async ({
  page,
}) => {
  const { drawing, errors } = await open(page, "grow");
  const height = async () => {
    const shown = await picture(drawing);
    const { n0 } = await spots(drawing, ["n0"]);
    let rows = 0;
    for (let y = -30; y <= 30; y += 1)
      if (
        // Left of the root, where its name stands: at the right is that of its child
        Array.from({ length: 60 }, (_, x) =>
          shown.at(n0!.x - 8 - x, n0!.y + y),
        ).some(orange)
      )
        rows += 1;
    return rows;
  };
  await expect.poll(height).toBeGreaterThan(6);
  await expect.poll(height).toBeLessThan(17);
  await act(page, "Larger font");
  await expect.poll(height).toBeGreaterThan(18);
  expect(errors).toEqual([]);
});

test("the labels go with a drawing the browser takes away, and come back with it", async ({
  page,
}) => {
  const { drawing } = await open(page, "grow");
  await expect.poll(() => ink(drawing)).toBeGreaterThan(30);
  const before = await atRest(page, () => ink(drawing));
  const extension = await drawing
    .locator("canvas")
    .first()
    .evaluateHandle((canvas: HTMLCanvasElement) =>
      canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!,
    );
  await extension.evaluate((it) => it.loseContext());
  await expect(page.getByText(/^The browser has stopped/)).toBeVisible();
  await expect.poll(() => ink(drawing)).toBe(0);
  await extension.evaluate((it) => it.restoreContext());
  await expect.poll(() => ink(drawing)).toBe(before);
});

test("while a graph that has grown glides the earlier labels are there, and the new node's once it has arrived", async ({
  page,
}) => {
  await page.clock.install();
  const { drawing, errors } = await open(page, "grow");
  await expect.poll(() => ink(drawing)).toBeGreaterThan(30);
  await page.clock.pauseAt(Date.now() + 60_000);
  await press(page, "Grow");
  await expect(drawing).toHaveAccessibleName(/^Labels: 9 nodes/);
  const written = async () => {
    const shown = await picture(drawing);
    const at = await spots(drawing, ["n0", "added"]);
    return {
      // The root's name stands at its left, a leaf's at its right
      earlier: !!at.n0 && beside(shown, at.n0, [-1]) > 10,
      added: !!at.added && beside(shown, at.added, [1]) > 10,
    };
  };
  await page.clock.runFor(200);
  await expect.poll(written).toEqual({ earlier: true, added: false });
  await page.clock.runFor(2000);
  await expect.poll(written).toEqual({ earlier: true, added: true });
  expect(errors).toEqual([]);
});

test("while a force graph settles only the selected node has its label, and at the end those that have room", async ({
  page,
}) => {
  test.slow();
  await page.addInitScript(slowClockAndFrames);
  const { errors } = watch(page);
  await page.goto("/?case=labels-force");
  const drawing = page.getByRole("img", { name: /^Labels: / });
  await expect
    .poll(async () => Object.keys(await spots(drawing, ["n0", "n1"])), {
      timeout: 20_000,
    })
    .toEqual(["n0", "n1"]);
  await hold(page);
  await expect(drawing).toHaveAttribute("aria-busy", "true");
  await expect.poll(() => ink(drawing)).toBe(0);
  await act(page, "Select the first");
  await frames(page, 3);
  await expect.poll(() => ink(drawing)).toBeGreaterThan(20);
  const one = await ink(drawing);
  await expect(drawing).toHaveAttribute("aria-busy", "true");
  await release(page);
  await expect(drawing).not.toHaveAttribute("aria-busy", "true", {
    timeout: 60_000,
  });
  await expect.poll(() => ink(drawing)).toBeGreaterThan(3 * one);
  expect(errors).toEqual([]);
});

test.describe("on a screen with two pixels to one", () => {
  test.use({ deviceScaleFactor: 2 });

  test("the labels have as many, also in another size of the window", async ({
    page,
  }) => {
    const { drawing, canvas } = await open(page, "grow");
    await expect.poll(() => ink(drawing)).toBeGreaterThan(30);
    const isSharp = async () => {
      const { width, height } = (await canvas.boundingBox())!;
      const box = (await drawing.boundingBox())!;
      const has = await canvas.evaluate((it: HTMLCanvasElement) => [
        it.width,
        it.height,
      ]);
      return (
        Math.abs(has[0] - 2 * width) <= 1 &&
        Math.abs(has[1] - 2 * height) <= 1 &&
        Math.abs(width - box.width) <= 1
      );
    };
    await expect.poll(isSharp).toBe(true);
    await page.setViewportSize({ width: 700, height: 600 });
    await expect.poll(isSharp).toBe(true);
  });
});
