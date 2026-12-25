// Whether the ground under the drawing is dark, however the application writes its colour. In browsers:
// site/browser/moving-lines.spec.ts
import { afterEach, expect, test, vi } from "vitest";
import { followSight } from "./edge-look.ts";

// What a browser paints for a colour that it does not write as rgb()
const PAINTED: Record<string, number[]> = {
  "oklch(0.2 0.02 260)": [15, 23, 42, 255],
  "color(srgb 0.95 0.95 0.95)": [242, 242, 242, 255],
  "oklch(0.2 0.02 260 / 0)": [0, 0, 0, 0],
  // What it does not take leaves the canvas as it is
  "": [0, 0, 0, 255],
};

afterEach(() => void vi.restoreAllMocks());

function sightOn(colour: () => string) {
  const filled = vi.fn();
  const context = {
    fillStyle: "",
    fillRect: filled,
    getImageData: () => ({ data: PAINTED[context.fillStyle] }),
  };
  // As a canvas does: there is no context of a kind that it does not know
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((
    kind: string,
  ) => (kind === "2d" ? context : null)) as never);
  vi.spyOn(window, "getComputedStyle").mockReturnValue({
    get backgroundColor() {
      return colour();
    },
  } as CSSStyleDeclaration);
  const element = document.createElement("div");
  return { filled, sight: followSight(element, () => 1, vi.fn()) };
}

test.each([
  ["rgb(15, 23, 42)", "dark"],
  ["rgb(250, 250, 250)", "light"],
  // Blue counts for little, and still counts
  ["rgb(140, 140, 255)", "light"],
  ["rgba(0, 0, 0, 0)", "light"],
  // Just as light as it takes for dark lines: 128 of 255
  ["rgb(4, 210, 31)", "light"],
  ["oklch(0.2 0.02 260)", "dark"],
  ["color(srgb 0.95 0.95 0.95)", "light"],
  ["oklch(0.2 0.02 260 / 0)", "light"],
  ["", "light"],
])("the ground %j is %s", (colour, ground) => {
  expect(sightOn(() => colour).sight().ground).toBe(ground);
});

test("a colour is painted once to be read, until it is another one", () => {
  let colour = "oklch(0.2 0.02 260)";
  const { filled, sight } = sightOn(() => colour);
  for (let i = 0; i < 5; i += 1) sight();
  expect(filled).toHaveBeenCalledTimes(1);
  colour = "color(srgb 0.95 0.95 0.95)";
  expect(sight().ground).toBe("light");
  expect(filled).toHaveBeenCalledTimes(2);
});
