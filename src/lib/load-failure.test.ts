// A drawing library that cannot be loaded: it cannot without the browser's WebGL2RenderingContext. In a file of its own,
// since a module that has been loaded once is not loaded again
import { render, screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { GraphView } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// The browser is asked at once, and the library reads the class once it is loaded
function failing() {
  vi.stubGlobal("WebGL2RenderingContext", class {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    getExtension: () => null,
  } as unknown as WebGL2RenderingContext);
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const nodes = [{ id: "a", label: "Heart" }];
  // Buttons below the drawing, which are not to stay without one
  const controls = "below" as unknown as boolean;
  const props = { nodes, edges: [], label: "Anatomy", controls };
  const view = render(GraphView, props);
  vi.stubGlobal("WebGL2RenderingContext", undefined);
  return { logged, ...view };
}

test("a library that cannot be loaded is told of, also to the developer", async () => {
  const { logged } = failing();
  expect(await screen.findByText("The graph could not be drawn.")).toBeTruthy();
  expect(logged).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
});

test("once the graph is off the page nobody is told", async () => {
  const { logged, unmount } = failing();
  unmount();
  await vi.dynamicImportSettled();
  expect(logged).not.toHaveBeenCalled();
});
