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

// The names on a light page and on a dark one
const INK = "rgb(31, 41, 55)";
const PALE = "rgb(255, 255, 255)";

function sightOn(colour: () => string, names: () => string = () => INK) {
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
    get color() {
      return names();
    },
    get backgroundColor() {
      return colour();
    },
    getPropertyValue: (property: string) =>
      property === "color"
        ? names()
        : property === "background-color"
          ? colour()
          : "",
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
  ["rgb(4, 210, 31)", "light"],
  // White is read worse on the first than black, on the second better (WCAG)
  ["rgb(120, 120, 120)", "light"],
  ["rgb(111, 111, 111)", "dark"],
  ["oklch(0.2 0.02 260)", "dark"],
  ["color(srgb 0.95 0.95 0.95)", "light"],
  ["oklch(0.2 0.02 260 / 0)", "light"],
  ["", "light"],
])("the ground %j is %s", (colour, ground) => {
  expect(sightOn(() => colour).sight().ground).toBe(ground);
});

// What lets the page through is reckoned over what the names are best read on
test.each([
  ["rgba(0, 0, 0, 0)", PALE, "dark"],
  ["oklch(0.2 0.02 260 / 0)", PALE, "dark"],
  ["rgba(0, 0, 0, 0.3)", INK, "light"],
  ["rgba(0, 0, 0, 0.7)", INK, "dark"],
  ["rgba(255, 255, 255, 0.3)", PALE, "dark"],
])("under %j with names in %s the ground is %s", (colour, names, ground) => {
  const seen = sightOn(
    () => colour,
    () => names,
  );
  expect(seen.sight().ground).toBe(ground);
});

test("a transparent drawing has another ground once the names have another colour", () => {
  let names = INK;
  const { sight } = sightOn(
    () => "rgba(0, 0, 0, 0)",
    () => names,
  );
  expect(sight().ground).toBe("light");
  names = PALE;
  expect(sight().ground).toBe("dark");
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
