// The programs that the graphics card runs take longer to make than all else a small graph needs. Sigma would make those
// of its own labels too, which the package does not draw.
import { expect, test } from "@playwright/test";
import { look, watch } from "./page.ts";

interface Counted {
  readonly made: Set<WebGLProgram>;
  readonly used: Set<WebGLProgram>;
}

// Run in the page before it opens
function countPrograms() {
  const counted: Counted = { made: new Set(), used: new Set() };
  Object.assign(window, { counted });
  const { prototype } = WebGL2RenderingContext;
  const note = (name: "linkProgram" | "useProgram", all: Set<WebGLProgram>) => {
    const own = Reflect.get(prototype, name) as () => unknown;
    Object.assign(prototype, {
      [name](this: WebGL2RenderingContext, program: WebGLProgram | null) {
        if (program) all.add(program);
        return Reflect.apply(own, this, [program]) as unknown;
      },
    });
  };
  note("linkProgram", counted.made);
  note("useProgram", counted.used);
}

test("no programs are made for labels that the drawing library is not to write", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.addInitScript(countPrograms);
  await page.goto("/");
  const drawing = page.getByRole("img", { name: /^Anatomy sample: / });
  await expect.poll(() => look(drawing)).toMatchObject({ anywhere: true });
  const { idle, used, error } = await page.evaluate(() => {
    const { made, used } = (window as unknown as { counted: Counted }).counted;
    const gl = document.querySelector("canvas")!.getContext("webgl2")!;
    return {
      idle: [...made].filter((program) => !used.has(program)).length,
      used: used.size,
      error: gl.getError(),
    };
  });
  expect(used).toBeGreaterThan(1);
  // Sigma (4.1.2) offers no way around the one that finds where its labels begin
  expect(idle).toBeLessThanOrEqual(1);
  expect(error).toBe(0);
  expect(errors).toEqual([]);
});
