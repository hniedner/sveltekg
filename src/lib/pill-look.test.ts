// The colours of pills, for each node's colour and each pair of the drawing's and the labels'.
import { expect, test } from "vitest";
import { apart, channelsOf, contrast, type Rgb } from "./colours.ts";
import { pillLooks, type Tokens } from "./pill-look.ts";

const LIGHT = { label: "#1f2937", drawing: "#ffffff" };
const DARK = { label: "#ffffff", drawing: "#181818" };
const looksOn = (page: Partial<Tokens>) => {
  const looks = pillLooks();
  looks.take({ ...LIGHT, pill: "", text: "", ...page });
  return looks;
};
const rgb = (color: string) => channelsOf(color).slice(0, 3) as unknown as Rgb;

// Those that are hardly darker than white, or lighter than a dark page, and have a hue all the same
test.each([
  ["light", LIGHT, ["#ffd700", "#a3e635", "#7dd3fc", "#f9a8d4", "#00ffff"]],
  ["dark", DARK, ["#0000ff", "#8b0000", "#1e3a8a", "#581c87"]],
])(
  "on a %s page each colour with a hue has a ground of its own, within a border that is seen",
  (_, page, colors) => {
    const looks = colors.map((color) => looksOn(page).rest(color));
    expect(new Set(looks.map(({ ground }) => ground)).size).toBe(colors.length);
    for (const { ground, border } of looks) {
      const [red, green, blue] = rgb(ground);
      expect(new Set([red, green, blue]).size).toBeGreaterThan(1);
      expect(contrast(rgb(border), rgb(page.drawing))).toBeGreaterThanOrEqual(
        1.5,
      );
    }
  },
);

test.each([
  ["white on a light page", LIGHT, "#ffffff"],
  ["a pale grey on a light page", LIGHT, "#cccccc"],
  ["black on a dark page", DARK, "#000000"],
])(
  "%s, which would tint nothing, has a quiet ground from the labels' colour",
  (_, page, color) => {
    const { ground } = looksOn(page).rest(color);
    expect(apart(rgb(ground), rgb(page.drawing))).toBeGreaterThan(10);
  },
);

test("letters are read as well as on the drawing, up to 4.5 to 1, whatever the colours", () => {
  let seed = 7;
  const colour = () => {
    seed = (seed * 48271) % 2147483647;
    return `#${(seed % 0xffffff).toString(16).padStart(6, "0")}`;
  };
  const worse = Array.from({ length: 5000 }, () => {
    const [label, drawing, node] = [colour(), colour(), colour()];
    const { ground, letters } = looksOn({ label, drawing }).rest(node);
    const least = Math.min(4.5, contrast(rgb(label), rgb(drawing)));
    const is = contrast(rgb(letters), rgb(ground));
    return is < least - 1e-9 ? [label, drawing, node, is] : [];
  }).filter((one) => one.length > 0);
  expect(worse).toEqual([]);
});

test.each(["#004080", "#ffee00", "#808080"])(
  "a ground of the application's own, %s, has letters that are read, black or white",
  (pill) => {
    const { ground, letters } = looksOn({ pill }).rest("#ff0000");
    expect(ground).toBe(`rgb(${rgb(pill).join(", ")})`);
    expect(["rgb(0, 0, 0)", "rgb(255, 255, 255)"]).toContain(letters);
    expect(contrast(rgb(ground), rgb(letters))).toBeGreaterThan(4.5);
  },
);
