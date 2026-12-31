// The text of the boxes, which the drawing of the labels writes into the picture, and what the drawing offers of the
// names to the rest of the package.
import { expect, test, vi } from "vitest";
import { stage, withFonts } from "../../test/label-stage.ts";
import { named } from "./labels.js";

withFonts();

test("each box has its text written where it is, in the colours it is drawn in, and a dot has none", () => {
  const { setNode, mark, look, spot } = stage();
  const write = vi.fn();
  const ink = "#010203";
  setNode("a", {
    box: { write, discs: () => [], w: 40, h: 20 },
    ...{ ink, color: "#111111", borderColor: "#222222", borderWidth: 3 },
  });
  mark("a", "muted");
  look();
  expect(write).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    expect.any(Number),
    {
      ...spot("a"),
      // Muted, it is filled as a muted dot is
      ...{ share: 1, ink, muted: true, fill: "#e5e7eb" },
      border: { color: "#222222", width: 3 },
    },
  );
});

test("what the drawing offers of the names is what the labels do", () => {
  const written = { ruler: vi.fn(), covered: vi.fn(), setLabels: vi.fn() };
  const offered = named(written as unknown as Parameters<typeof named>[0], {});
  offered.ruler();
  offered.covered();
  offered.setLabels("pills");
  expect(written.ruler).toHaveBeenCalledOnce();
  expect(written.covered).toHaveBeenCalledOnce();
  expect(written.setLabels).toHaveBeenCalledExactlyOnceWith("pills");
});

test("the lines whose names are to be written have the picture drawn again for them", () => {
  const { it, redraw } = stage();
  redraw.mockClear();
  it.lines(["0"]);
  expect(redraw).toHaveBeenCalledOnce();
});
