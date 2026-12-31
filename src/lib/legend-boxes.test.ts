// What the legend shows of boxes.
import { render, screen } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { DARK, grounded } from "../../test/pair-stage.ts";
import { GraphLegend, type GraphStyle } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Of a box of text alone, whose sample is in the colour of its text
test("where only the text of a box has a colour for each scheme, its sample follows the ground", async () => {
  grounded(DARK);
  const graphStyle: GraphStyle = {
    nodeTypes: {
      term: {
        color: "#00000000",
        borderWidth: 0,
        box: { textColor: { light: "#111111", dark: "#eeeeee" } },
      },
    },
  };
  render(GraphLegend, { graphStyle });
  await tick();
  flushSync();
  const entry = screen.getByRole("listitem");
  const fills = [...entry.querySelectorAll("path")].map((path) =>
    path.getAttribute("fill"),
  );
  expect(fills).toContain("#eeeeee");
});
