// The view until its drawing is there. As a server renders it: server-render.test.ts and site/browser/served.spec.ts
import { screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph, loadingGraph } from "../../test/drawn-graph.ts";
import { unusable } from "../../test/unusable-words.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const drawing = () => screen.getByRole("img", { name: /^Anatomy/ });

test("the drawing is said to be busy until it is there", async () => {
  const { loaded } = await loadingGraph();
  expect(drawing().getAttribute("aria-busy")).toBe("true");
  await loaded();
  expect(drawing().getAttribute("aria-busy")).toBe("false");
});

test("the keys are told of with the drawing, on which they act", async () => {
  const { loaded } = await loadingGraph();
  expect(screen.queryByRole("application")).toBeNull();
  await loaded();
  expect(screen.queryByRole("application", { name: "Anatomy" })).not.toBeNull();
});

test("the buttons to zoom are there while the drawing is loading, and what they are pressed for is done once it is there", async () => {
  const { loaded, since } = await loadingGraph();
  flushSync();
  screen.getByRole("button", { name: "Zoom in" }).click();
  await loaded();
  expect(since()).toContain("zoom 1");
});

test.each(unusable(DEFAULT_MESSAGES))(
  "%s leave the buttons over the drawing their own names",
  async (_, messages) => {
    await drawnGraph({ messages });
    const view = screen.getByRole("group", { name: "View" });
    expect(
      [...view.children].map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Zoom in", "Zoom out", "Show the whole graph"]);
  },
);

// As from data that nobody has checked
test.each([undefined, null])(
  "a graph whose label is %s has no name, and no word for that in its place",
  async (label) => {
    await drawnGraph({ label: label as never });
    const view = document.querySelector(".skg")!;
    expect(view.getAttribute("aria-label")).toBe("");
  },
);
