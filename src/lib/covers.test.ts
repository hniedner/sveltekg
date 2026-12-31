// What lies over the drawing, by which names keep out from under it. jsdom lays nothing out: each element of the
// component is told its box.
import { render, waitFor } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import MenuHost from "../../test/MenuHost.svelte";
import { buttonsOver, coversOf } from "./covers.ts";

afterEach(() => void vi.restoreAllMocks());

type Box = readonly [x: number, y: number, width: number, height: number];

// The drawing, 800 by 600, at 100, 50 of the page
const VIEW: Box = [100, 50, 800, 600];

function lies(element: Element, [x, y, width, height]: Box): void {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    ...{ x, y, width, height },
  } as DOMRect);
}

// The component with its buttons, its overview map and words of the application's own, over its drawing
async function stage() {
  const it = await drawnGraph();
  const drawing = it.create.mock.calls[0][0];
  lies(drawing, VIEW);
  const find = (selector: string) => document.querySelector(selector)!;
  const parts = {
    buttons: find("[role=group].skg-controls"),
    map: find(".skg-minimap"),
    words: [...document.querySelectorAll("p")].find(
      (p) => p.textContent === "Words of its own",
    )!,
  };
  // Whatever holds the drawing is as large as it
  const holder = [...drawing.closest(".skg-stage")!.children].find((part) =>
    part.contains(drawing),
  )!;
  lies(holder, VIEW);
  return { drawing, parts };
}

test("the parts over the drawing cover it, from its top left", async () => {
  const { drawing, parts } = await stage();
  lies(parts.buttons, [820, 60, 70, 100]);
  lies(parts.map, [110, 510, 160, 120]);
  lies(parts.words, [300, 60, 200, 20]);
  expect(coversOf(drawing)).toEqual(
    expect.arrayContaining([
      { x: 720, y: 10, width: 70, height: 100 },
      { x: 10, y: 460, width: 160, height: 120 },
      { x: 200, y: 10, width: 200, height: 20 },
    ]),
  );
  // Neither the drawing nor what holds it, which its size would exclude too
  expect(coversOf(drawing)).toHaveLength(3);
});

test.each<[string, Box, number]>([
  ["a part that is not shown", [120, 60, 0, 0], 0],
  ["a part without a height", [120, 60, 200, 0], 0],
  ["a part of just under half the view", [100, 50, 800, 299], 1],
  [
    "a panel of half the view, which is beside the graph",
    [100, 50, 400, 600],
    0,
  ],
])("%s", async (_, box, count) => {
  const { drawing, parts } = await stage();
  lies(parts.buttons, [0, 0, 0, 0]);
  lies(parts.map, [0, 0, 0, 0]);
  lies(parts.words, box);
  expect(coversOf(drawing)).toHaveLength(count);
});

test("on a page that shows the graph twice as large, its parts are told in the drawing's own pixels", async () => {
  const { drawing, parts } = await stage();
  lies(parts.map, [0, 0, 0, 0]);
  lies(parts.words, [0, 0, 0, 0]);
  lies(parts.buttons, [820, 60, 70, 100]);
  // The window's pixels are those above
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    ...{ width: VIEW[2], height: VIEW[3] },
  } as DOMRect);
  vi.spyOn(drawing, "offsetWidth", "get").mockReturnValue(400);
  vi.spyOn(drawing, "offsetHeight", "get").mockReturnValue(300);
  const cover = { x: 360, y: 5, width: 35, height: 50 };
  expect(coversOf(drawing)).toEqual([cover]);
  expect(buttonsOver(drawing)).toEqual(cover);
});

test("an open menu covers nothing: it is gone at the next press", async () => {
  const { drawing, parts } = await stage();
  Object.values(parts).forEach((part) => lies(part, [0, 0, 0, 0]));
  render(MenuHost, {
    target: drawing.closest(".skg-stage") as HTMLElement,
    props: { start: { x: 200, y: 200 }, labels: ["Expand"] },
  });
  const menu = await waitFor(() => {
    const found = document.querySelector("[role=menu]");
    if (!found) throw new Error("no menu");
    return found;
  });
  // jsdom does not tell an element's role by its property
  Object.defineProperty(menu, "role", { value: "menu" });
  lies(menu, [200, 200, 120, 40]);
  const host = [...drawing.closest(".skg-stage")!.children].find((part) =>
    part.contains(menu),
  )!;
  expect(host).toBe(menu);
  expect(coversOf(drawing)).toEqual([]);
});

test("a drawing without buttons of its own has nothing of theirs over it", () => {
  const stage = document.body.appendChild(document.createElement("div"));
  stage.className = "skg-stage";
  const drawing = stage.appendChild(document.createElement("div"));
  expect(buttonsOver(drawing)).toBeUndefined();
  stage.remove();
});
