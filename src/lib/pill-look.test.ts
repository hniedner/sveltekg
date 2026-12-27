// The colours of pills, for each node's colour and each pair of the drawing's and the labels'.
import { afterEach, expect, test, vi } from "vitest";
import { channelsOf, contrast, type Rgb } from "./colours.ts";
import { pillLooks, type Tokens } from "./pill-look.ts";

const LIGHT = { label: "#1f2937", drawing: "#ffffff" };
const DARK = { label: "#ffffff", drawing: "#181818" };
const looksOn = (page: Partial<Tokens>) => {
  const looks = pillLooks();
  looks.take({ ...LIGHT, pill: "", text: "", ...page });
  return looks;
};
const rgb = (color: string) => channelsOf(color).slice(0, 3) as unknown as Rgb;
// In the channel where two colours are furthest apart, of 255
const distance = (one: string, other: string) =>
  Math.max(...rgb(one).map((value, i) => Math.abs(value - rgb(other)[i])));

afterEach(() => vi.restoreAllMocks());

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
    expect(distance(ground, page.drawing)).toBeGreaterThan(10);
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

test("the palest colour that still tints has a ground of its own, not the quiet one of the labels", () => {
  // Its ground is 10 of 255 from a white page, in red alone
  const [red, green, blue] = rgb(looksOn({}).rest("#b8ffff").ground);
  expect([red, green, blue]).toEqual([245, 255, 255]);
});

test("a dark page takes a stronger tint of a node's colour than a light one", () => {
  const [, green] = rgb(looksOn(LIGHT).rest("#ff0000").ground);
  const [red] = rgb(
    looksOn({ label: "#ffffff", drawing: "#000000" }).rest("#ff0000").ground,
  );
  // As much of the way from the page to red
  expect((255 - green) / 255).toBeLessThan(red / 255);
});

test("a border that is seen as it is takes nothing of the labels' colour", () => {
  const { border } = looksOn({ label: "#800000" }).rest("#0000ff");
  const [red, green] = rgb(border);
  expect(red).toBe(green);
});

test.each(["rgba(0, 0, 0, 0)", ""])(
  "where the drawing's colour is '%s', light labels get the pills of a dark page",
  (drawing) => {
    const on = looksOn({ label: "#ffffff", drawing }).rest("#ff0000");
    expect(on).toEqual(looksOn(DARK).rest("#ff0000"));
  },
);

test.each([
  ["#f00", "#ff0000"],
  ["#123", "#112233"],
  ["#abcd", "#aabbccdd"],
])("the short colour %s gives the same pill as %s", (short, long) => {
  expect(looksOn({}).rest(short)).toEqual(looksOn({}).rest(long));
  expect(looksOn({ pill: short }).rest("#000000")).toEqual(
    looksOn({ pill: long }).rest("#000000"),
  );
});

test("the pill of a selected node is turned round, also on the application's own ground", () => {
  const { ground, letters } = looksOn({ pill: "#ffee00" }).strong();
  expect([ground, letters]).toEqual(["rgb(31, 41, 55)", "rgb(255, 255, 255)"]);
});

test("where the application's own pills look turned round already, that of a selected node has the drawing's ground", () => {
  const { ground, letters } = looksOn({ pill: LIGHT.label }).strong();
  expect([ground, letters]).toEqual(["rgb(255, 255, 255)", "rgb(31, 41, 55)"]);
});

test("a ground that was the letters' colour before is taken for the pills as soon as it is theirs", () => {
  const looks = looksOn({ text: "#004080" });
  looks.take({ ...LIGHT, pill: "#004080", text: "" });
  expect(looks.rest("#ff0000").ground).toBe("rgb(0, 64, 128)");
});

// A browser's canvas that paints a colour as given here, for those that only it can read, as oklch()
function painting(painted: Record<string, number[]> | null) {
  const context = painted && {
    fillStyle: "",
    fillRect: () => undefined,
    getImageData(this: { fillStyle: string }) {
      return { data: painted[this.fillStyle] };
    },
  };
  return vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(context as never);
}
const WIDE = "oklch(0.45 0.31 264 / 0.5)";

test("a half transparent colour of a wider notation is painted as half transparent", () => {
  painting({ [WIDE]: [0, 0, 255, 128] });
  const same = `rgba(0, 0, 255, ${128 / 255})`;
  expect(looksOn({ pill: WIDE }).rest("#ff0000")).toEqual(
    looksOn({ pill: same }).rest("#ff0000"),
  );
});

test("where the browser gives no canvas to read a colour with, a wider notation counts as not set", () => {
  painting(null);
  expect(looksOn({ pill: WIDE }).rest("#ff0000")).toEqual(
    looksOn({}).rest("#ff0000"),
  );
});

test("colours that only a canvas can read are read once, not with each drawing or each name", () => {
  const canvases = painting({
    [WIDE]: [0, 0, 255, 128],
    tomato: [255, 99, 71, 255],
  });
  const looks = looksOn({ pill: "", text: WIDE });
  looks.rest("tomato");
  const read = canvases.mock.calls.length;
  expect(read).toBeGreaterThan(0);
  looks.take({ ...LIGHT, pill: "", text: WIDE });
  looks.rest("tomato");
  expect(canvases.mock.calls.length).toBe(read);
});
