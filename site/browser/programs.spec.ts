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
