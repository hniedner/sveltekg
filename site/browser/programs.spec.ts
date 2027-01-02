// The programs that the graphics card runs take longer to make than all else a small graph needs, so the first picture
// waits for the browser making them side by side.
import { expect, test } from "@playwright/test";
import { look, watch } from "./page.ts";

interface Counted {
  /** Programs that were begun */
  begun: number;
  /** As many of them as were begun when the page first waited for one, or for a part of one */
  atFirstWait?: number;
}

// Run in the page before it opens
function countPrograms() {
  const counted: Counted = { begun: 0 };
  Object.assign(window, { counted });
  const { prototype } = WebGL2RenderingContext;
  const before = (name: keyof WebGL2RenderingContext, note: () => void) => {
    const own = Reflect.get(prototype, name) as () => unknown;
    Object.assign(prototype, {
      [name](this: WebGL2RenderingContext, ...asks: unknown[]) {
        note();
        return Reflect.apply(own, this, asks) as unknown;
      },
    });
  };
  const wait = () => void (counted.atFirstWait ??= counted.begun);
  before("linkProgram", () => (counted.begun += 1));
  for (const name of [
    "getShaderParameter",
    "getProgramParameter",
    "getUniformLocation",
    "getAttribLocation",
  ] as const)
    before(name, wait);
}

test("the browser has all programs of the drawing to make before the page waits for one, and makes none twice", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.addInitScript(countPrograms);
  await page.goto("/?case=single");
  const drawing = page.getByRole("img", { name: /^Single node: / });
  await expect.poll(() => look(drawing)).toMatchObject({ middle: true });
  const { begun, atFirstWait, asked } = await page.evaluate(() => {
    const canvas = document.querySelector("canvas")!;
    const gl = canvas.getContext("webgl2")!;
    return {
      ...(window as unknown as { counted: Counted }).counted,
      asked: gl.getError(),
    };
  });
  expect(begun).toBeGreaterThan(1);
  expect(atFirstWait).toBe(begun);
  expect(asked).toBe(0);
  expect(errors).toEqual([]);
});

test("the programs that a drawing is given with its first dashed line are made side by side too, and one that begins with such a line makes them once", async ({
  page,
}) => {
  await page.addInitScript(countPrograms);
  const drawing = page.getByRole("img", { name: /^Dashes: / });
  const counted = () =>
    page.evaluate(() => (window as unknown as { counted: Counted }).counted);
  const drawn = () =>
    expect.poll(() => look(drawing)).toMatchObject({ anywhere: true });
  await page.goto("/?case=dashes-ranks");
  await drawn();
  const dashed = await counted();
  expect(dashed.atFirstWait).toBe(dashed.begun);

  await page.goto("/?case=dashes");
  await drawn();
  expect((await counted()).begun).toBe(dashed.begun);
  await page.evaluate(() =>
    Object.assign((window as unknown as { counted: Counted }).counted, {
      begun: 0,
      atFirstWait: undefined,
    }),
  );
  await page.getByRole("button", { name: "Dashes" }).click();
  await expect.poll(async () => (await counted()).begun).toBeGreaterThan(1);
  const late = await counted();
  expect(late.atFirstWait).toBe(late.begun);
  // What stood in for the browser's own ways of making programs has gone again, but for how exactly they read
  const left = await page.evaluate(() =>
    Object.keys(document.querySelector("canvas")!.getContext("webgl2")!),
  );
  expect(left).toEqual(["shaderSource"]);
});

// Run in the page before it opens
function keepSources() {
  const sources: string[] = [];
  Object.assign(window, { sources });
  const { prototype } = WebGL2RenderingContext;
  const own = Reflect.get(prototype, "shaderSource") as () => unknown;
  prototype.shaderSource = function (shader, source) {
    sources.push(source);
    Reflect.apply(own, this, [shader, source]);
  };
}

// Of what is given the browser. It was 52,000 with five paths, for which a compiler on Windows took five seconds, and is
// half of that with one: the library writes each path out some ten times, twice of them once for each shape of a node
const LONGEST = 30_000;

test("the lines of edges are one path in all programs, none of which is so long that Windows takes seconds for it", async ({
  page,
}) => {
  await page.addInitScript(keepSources);
  await page.goto("/");
  const drawing = page.getByRole("img", { name: /^Anatomy sample: / });
  await expect.poll(() => look(drawing)).toMatchObject({ anywhere: true });
  const sources = await page.evaluate(
    () => (window as unknown as { sources: string[] }).sources,
  );
  const paths = sources.map(
    (source) => source.match(/^vec2 path_\w+_position\(/gm)?.length ?? 0,
  );
  expect(Math.max(...paths)).toBe(1);
  expect(Math.max(...sources.map(({ length }) => length))).toBeLessThan(
    LONGEST,
  );
});

test("where nodes stand is read as it was written: no program leaves that to the browser, which may round it to some pixels", async ({
  page,
}) => {
  await page.addInitScript(keepSources);
  await page.goto("/");
  const drawing = page.getByRole("img", { name: /^Anatomy sample: / });
  await expect.poll(() => look(drawing)).toMatchObject({ anywhere: true });
  const sources = await page.evaluate(
    () => (window as unknown as { sources: string[] }).sources,
  );
  const reading = sources.filter((source) => source.includes("sampler2D"));
  expect(reading.length).toBeGreaterThan(0);
  const firsts = reading.map((source) => /.*sampler2D.*/.exec(source)![0]);
  expect(new Set(firsts)).toEqual(new Set(["precision highp sampler2D;"]));
});
