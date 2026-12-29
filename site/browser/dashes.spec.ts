// Dashed and dotted lines as they are drawn. The programs for them come into a drawing that is there, by inner ways of the
// drawing library (src/lib/dashes.ts): where those are others, this fails.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { atRest, drag, picture, watch, type Rgb } from "./page.ts";

const COLOURS = {
  solid: [208, 0, 0],
  dashed: [0, 160, 0],
  dotted: [0, 0, 208],
  bent: [208, 0, 208],
  loop: [128, 96, 0],
} satisfies Record<string, Rgb>;
type Name = keyof typeof COLOURS;
const WIDTH = 4;

const by = (a: Rgb, b: Rgb) =>
  Math.max(...a.map((value, i) => Math.abs(value - b[i])));

/** The pieces of each line, by their first and last column, and how high the last one is */
async function pieces(drawing: Locator, name: Name) {
  const { width, height, at } = await picture(drawing);
  const isIn = (x: number, y: number) => by(at(x, y), COLOURS[name]) < 90;
  const highs = Array.from({ length: width - 6 }, (_, i) => {
    let high = 0;
    for (let y = 3; y < height - 3; y += 1) if (isIn(i + 3, y)) high += 1;
    return high;
  });
  const found: { from: number; to: number; high: number }[] = [];
  highs.forEach((high, x) => {
    if (high === 0) return;
    const last = found.at(-1);
    if (last?.to !== x) found.push({ from: x, to: x + 1, high });
    else Object.assign(last, { to: x + 1, high: Math.max(last.high, high) });
  });
  return found;
}

async function open(page: Page, name = "dashes") {
  const { errors } = watch(page);
  await page.goto(`/?case=${name}`);
  const drawing = page.getByRole("img", { name: /^Dashes: / });
  await expect
    .poll(async () => (await pieces(drawing, "solid")).length)
    .toBe(1);
  const toggle = () => page.getByRole("button", { name: "Dashes" }).click();
  return { drawing, errors, toggle };
}

const middle = (all: readonly number[]) =>
  [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)];

/** The usual length of a dash and of what one and the next gap take, without the first and the last ones */
function usual(all: Awaited<ReturnType<typeof pieces>>) {
  const inner = all.slice(1, -2);
  return {
    dash: middle(inner.map(({ from, to }) => to - from)),
    step: middle(inner.slice(1).map(({ from }, i) => from - inner[i].from)),
  };
}

const near = (value: number, wanted: number, by: number) =>
  expect(Math.abs(value - wanted)).toBeLessThanOrEqual(by);

async function hasDashes(drawing: Locator) {
  await expect
    .poll(async () => (await pieces(drawing, "dashed")).length)
    .toBeGreaterThan(6);
  const dashed = await pieces(drawing, "dashed");
  const { dash, step } = usual(dashed);
  near(step, 7 * WIDTH, 1);
  near(dash, 4 * WIDTH, 2);
  // The arrow, which is higher than the line, is one piece
  expect(dashed.at(-1)!.high).toBeGreaterThan(1.5 * WIDTH);
  const dots = usual(await pieces(drawing, "dotted"));
  near(dots.step, 3 * WIDTH, 1);
  near(dots.dash, WIDTH, 2);
  expect(await pieces(drawing, "solid")).toHaveLength(1);
}

test("the first dashed and dotted lines come into the drawing that is there: evenly, their arrows whole, and a loop solid", async ({
  page,
}) => {
  const { drawing, errors, toggle } = await open(page);
  const loop = await pieces(drawing, "loop");
  await toggle();
  await hasDashes(drawing);
  expect((await pieces(drawing, "bent")).length).toBeGreaterThan(6);
  expect(await pieces(drawing, "loop")).toEqual(loop);
  await toggle();
  await expect
    .poll(async () => (await pieces(drawing, "dashed")).length)
    .toBe(1);
  expect(errors).toEqual([]);
});

test("dashes and dots of a wide line are as long as those of one of 4 pixels, so that a short line has gaps too", async ({
  page,
}) => {
  const { drawing, toggle } = await open(page, "dashes-wide");
  await toggle();
  await expect
    .poll(async () => (await pieces(drawing, "dashed")).length)
    .toBeGreaterThan(6);
  const dashed = usual(await pieces(drawing, "dashed"));
  near(dashed.step, 7 * WIDTH, 1);
  near(dashed.dash, 4 * WIDTH, 2);
  const dots = usual(await pieces(drawing, "dotted"));
  near(dots.step, 3 * WIDTH, 1);
  near(dots.dash, WIDTH, 2);
  expect(await pieces(drawing, "solid")).toHaveLength(1);
});

test("a line thinner than a pixel has the dashes of one of a pixel, or they would fall between the pixels", async ({
  page,
}) => {
  const { drawing, toggle } = await open(page, "dashes-thin");
  await toggle();
  // Its colour is pale: of the row of the dashed line, where it is more than half as strong as anywhere there
  const rises = async () => {
    const { width, height, at } = await picture(drawing);
    const from = Math.round(width / 2) - 70;
    const strengths = Array.from({ length: 140 }, (_, i) => {
      let most = 0;
      for (let y = 3; y < height - 3; y += 1) {
        const [red, green, blue] = at(from + i, y);
        // Green is the dashed line alone
        most = Math.max(most, green - Math.max(red, blue));
      }
      return most;
    });
    const half = Math.max(...strengths) / 2;
    return strengths.flatMap((now, i) =>
      i > 0 && now > half && strengths[i - 1] <= half ? [i] : [],
    );
  };
  await expect.poll(async () => (await rises()).length).toBeGreaterThan(15);
  const all = await rises();
  const steps = all.slice(1).map((x, i) => x - all[i]);
  expect(middle(steps)).toBe(7);
  expect(Math.max(...steps)).toBeLessThanOrEqual(8);
});

test("the view stays where the user has moved it when the first dashed line comes", async ({
  page,
}) => {
  const { drawing, toggle } = await open(page);
  const whole = await pieces(drawing, "solid");
  await drag(page, drawing, { x: 0, y: 20 });
  await drag(page, drawing, { x: 30, y: 0 });
  await page.mouse.move(0, 0);
  await expect
    .poll(async () => (await pieces(drawing, "solid"))[0].from)
    .toBeGreaterThan(whole[0].from + 20);
  const before = await atRest(page, () => pieces(drawing, "solid"));
  await toggle();
  await hasDashes(drawing);
  expect(await pieces(drawing, "solid")).toEqual(before);
});

test("a drawing that the browser takes away and gives back has its dashes again", async ({
  page,
}) => {
  const { drawing, toggle } = await open(page);
  await toggle();
  await hasDashes(drawing);
  const extension = await drawing
    .locator("canvas")
    .first()
    .evaluateHandle((canvas: HTMLCanvasElement) =>
      canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!,
    );
  const notice = page.getByText(/^The browser has stopped/);
  await extension.evaluate((it) => it.loseContext());
  await expect(notice).toBeVisible();
  await extension.evaluate((it) => it.restoreContext());
  await expect(notice).toHaveCount(0);
  await hasDashes(drawing);
});

// The vertices of a line lie apart, and where it bends at once dashes that are reckoned between them wrongly run together
test("a line that a layout by ranks bends has its dashes evenly up to its node", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.goto("/?case=dashes-ranks");
  const drawing = page.getByRole("img", { name: /^Dashes: / });
  const lines: [Rgb, dash: number, gap: number][] = [
    [[208, 0, 0], 4, 3],
    [[0, 0, 208], 1, 2],
    [[0, 160, 0], 4, 3],
  ];
  const shot = () =>
    atRest(page, () => drawing.screenshot({ scale: "css" }).then(String));
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  await shot();
  const { width, height, at } = await picture(drawing);
  const thick = 3;
  for (const [colour, dash, gap] of lines) {
    const isIn = (x: number, y: number) => by(at(x, y), colour) < 100;
    const rows = Array.from({ length: height - 6 }, (_, i) => i + 3);
    const columns = Array.from({ length: width - 6 }, (_, i) => i + 3).filter(
      (x) => rows.some((y) => isIn(x, y)),
    );
    const [first, last] = [columns[0], columns.at(-1)!];
    // Beyond what it shares with others
    const own = columns.filter((x) => x > first + 20);
    const gaps = own.slice(1).map((x, i) => x - own[i] - 1);
    expect.soft(Math.max(...gaps), "gap").toBeLessThanOrEqual(gap * thick + 2);
    const end = rows.filter((y) => isIn(last, y));
    const row = end[Math.floor(end.length / 2)];
    let [run, longest] = [0, 0];
    for (const x of Array.from({ length: width }, (_, i) => i)) {
      run = x > first + 20 && isIn(x, row) ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    expect.soft(longest, "dash").toBeLessThanOrEqual(dash * thick + 3);
  }
  expect(errors).toEqual([]);
});
