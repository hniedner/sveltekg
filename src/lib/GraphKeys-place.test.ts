// Where the button over the current node is, and when the view and the page go to it. As it is seen:
// site/browser/keyboard.spec.ts
import { fireEvent, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NODES, shown } from "../../test/graph-keys.ts";

const SIDES = { width: 300, height: 100 };

beforeEach(() => {
  // jsdom lays nothing out
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
    SIDES.width,
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
    SIDES.height,
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// How large the button is, and where its middle
function standing() {
  const { style } = screen.getByRole("button");
  const [left, top, width, height] = (
    ["left", "top", "width", "height"] as const
  ).map((side) => Number.parseFloat(style[side]));
  return { x: left + width / 2, y: top + height / 2, width, height };
}

test.each([
  ["over its node", { x: 120, y: 40 }, { x: 120, y: 40 }],
  [
    "at the right edge for a node beyond it",
    { x: 900, y: 40 },
    { x: 300, y: 40 },
  ],
  ["at the left edge", { x: -70, y: 40 }, { x: 0, y: 40 }],
  ["at the lower edge", { x: 120, y: 500 }, { x: 120, y: 100 }],
  ["at the upper edge", { x: 120, y: -1 }, { x: 120, y: 0 }],
])("the middle of the button is %s", (_, at, middle) => {
  shown({ nodes: [NODES[0]], at: { a: at } });
  expect(standing()).toMatchObject(middle);
});

test.each([
  ["is as large as a pointer needs over a small node", 1, 24, 24],
  ["reaches beyond a large one, but not by far", 30, 61, 80],
])("the button %s", (_, radius, least, most) => {
  shown({ radius });
  const { width, height } = standing();
  expect(width).toBe(height);
  expect(width).toBeGreaterThanOrEqual(least);
  expect(width).toBeLessThanOrEqual(most);
});

test("the button goes with its node each time the graph is drawn, but not while the graph is out of sight", async () => {
  const { move, draw, arrange, arranged } = shown({ nodes: [NODES[0]] });
  move({ a: { x: 60, y: 20 } });
  draw();
  expect(standing()).toMatchObject({ x: 60, y: 20 });
  move({ a: { x: 200, y: 70 } });
  await arrange();
  expect(standing()).toMatchObject({ x: 60, y: 20 });
  draw();
  expect(standing()).toMatchObject({ x: 60, y: 20 });
  await arranged({ a: { x: 240, y: 80 } });
  expect(standing()).toMatchObject({ x: 240, y: 80 });
});

test("the button is over the node an arrow leads to at once, before the graph is drawn again", async () => {
  const { button } = shown();
  button().focus();
  await fireEvent.keyDown(button(), { key: "ArrowRight" });
  expect(standing()).toMatchObject({ x: 200, y: 50 });
});

test("the focus arrives at the node nearest to the middle, along both sides", () => {
  const { heard, button } = shown({
    at: { a: { x: 150, y: 190 }, b: { x: 150, y: 60 }, c: { x: 290, y: 50 } },
  });
  button().focus();
  expect(heard).toEqual(["current b"]);
});

test.each([
  ["glides", false],
  ["jumps where motion is not wanted", true],
] as const)(
  "the view %s to the node that the keyboard comes to, and stays for one that is pressed",
  async (_, still) => {
    const { revealed, press, button } = shown({ still });
    press(NODES[0]);
    expect(revealed).toEqual([]);
    await fireEvent.keyDown(button(), { key: "ArrowRight" });
    button().blur();
    button().focus();
    expect(revealed).toEqual([
      ["b", still],
      ["b", still],
    ]);
  },
);

test("the keys that zoom keep the node that the keyboard is on in view, once the view has zoomed", async () => {
  const { heard, revealed, button } = shown();
  button().focus();
  revealed.length = 0;
  await fireEvent.keyDown(button(), { key: "+" });
  await tick();
  expect(heard.at(-1)).toBe("zoom 1");
  expect(revealed).toEqual([["b", false]]);
});

test("whether the node is in view is asked before the view zooms, and it is brought back after that", async () => {
  const { heard, revealed, button, move } = shown();
  button().focus();
  revealed.length = 0;
  // As the zoom has it leave the view
  const push = heard.push.bind(heard);
  heard.push = (...all) => {
    if (all.includes("zoom 1")) move({ b: { x: -900, y: 50 } });
    expect(revealed).toEqual([]);
    return push(...all);
  };
  await fireEvent.keyDown(button(), { key: "+" });
  await tick();
  expect(heard.at(-1)).toBe("zoom 1");
  expect(revealed).toEqual([["b", false]]);
});

test("a node that the user has moved the view away from is not brought back by the keys that zoom", async () => {
  const { heard, revealed, button, move, draw } = shown();
  button().focus();
  move({ b: { x: -900, y: 50 } });
  draw();
  revealed.length = 0;
  await fireEvent.keyDown(button(), { key: "+" });
  await tick();
  expect(heard.at(-1)).toBe("zoom 1");
  expect(revealed).toEqual([]);
});

test("the page scrolls with the node that the keyboard comes to while the view glides there, no further than it must, and not later", async () => {
  vi.useFakeTimers({ toFake: ["performance"] });
  const scroll = vi
    .spyOn(Element.prototype, "scrollIntoView")
    .mockReturnValue(undefined);
  const { button, draw } = shown();
  vi.advanceTimersByTime(5000);
  draw();
  expect(scroll).not.toHaveBeenCalled();
  button().focus();
  await fireEvent.keyDown(button(), { key: "ArrowRight" });
  scroll.mockClear();
  vi.advanceTimersByTime(400);
  draw();
  expect(scroll.mock.calls).toEqual([
    [{ block: "nearest", inline: "nearest" }],
  ]);
  expect(scroll.mock.contexts).toEqual([button()]);
  vi.advanceTimersByTime(5000);
  draw();
  expect(scroll).toHaveBeenCalledTimes(1);
});

test("a press scrolls the page neither to the node nor to the button that gets the focus", () => {
  const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
  const focus = vi.spyOn(HTMLElement.prototype, "focus");
  const { press, button } = shown();
  press(NODES[1]);
  expect(document.activeElement).toBe(button());
  expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  expect(scroll).not.toHaveBeenCalled();
});
