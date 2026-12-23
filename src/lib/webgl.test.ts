// How the browser gives WebGL2, by what its canvas answers.
import { afterEach, expect, test, vi } from "vitest";
import { webGL2 } from "./webgl.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A browser that gives the contexts for which `gives` holds; answers which it gave and which it got back */
function browser(gives: (needsCard: boolean) => boolean) {
  vi.stubGlobal("WebGL2RenderingContext", class {});
  let given = 0;
  let back = 0;
  const loseContext = () => (back += 1);
  const asked = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(((type: string, how?: WebGLContextAttributes) => {
      if (type !== "webgl2" || !gives(!!how?.failIfMajorPerformanceCaveat))
        return null;
      given += 1;
      return {
        getExtension: (name: string) =>
          name === "WEBGL_lose_context" ? { loseContext } : null,
      };
    }) as unknown as HTMLCanvasElement["getContext"]);
  return { asked, given: () => given, back: () => back };
}

test.each([
  ["fast, where a graphics card draws", () => true, "fast"],
  ["slow, where only software does", (card: boolean) => !card, "slow"],
])("WebGL2 is %s, and the context goes back", (_, gives, is) => {
  const { given, back } = browser(gives);
  expect(webGL2()).toBe(is);
  expect([given(), back()]).toEqual([1, 1]);
});

test("where the browser gives no context there is no WebGL2", () => {
  browser(() => false);
  expect(webGL2()).toBe("none");
});

test("where there is no WebGL2 at all no canvas is asked, which a DOM without canvases would report as an error", () => {
  const { asked } = browser(() => true);
  vi.stubGlobal("WebGL2RenderingContext", undefined);
  expect(webGL2()).toBe("none");
  expect(asked).not.toHaveBeenCalled();
});
