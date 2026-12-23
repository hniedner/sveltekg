// Which keys are the drawing's. What each does there: site/browser/keyboard.spec.ts
import { expect, test } from "vitest";
import { meant } from "./keys.ts";

type Held = "shiftKey" | "ctrlKey" | "metaKey" | "altKey";

const press = (key: string, ...held: Held[]) =>
  meant({
    key,
    shiftKey: held.includes("shiftKey"),
    ctrlKey: held.includes("ctrlKey"),
    metaKey: held.includes("metaKey"),
    altKey: held.includes("altKey"),
  });

test.each(["up", "down", "left", "right"] as const)(
  "the arrow %s goes that way, and pans that way with Shift",
  (to) => {
    const key = `Arrow${to[0].toUpperCase()}${to.slice(1)}`;
    const way = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] }[to];
    expect(press(key)).toEqual({ act: "go", to });
    const { x, y } = press(key, "shiftKey") as { x: number; y: number };
    expect([Math.sign(x), Math.sign(y)]).toEqual(way);
  },
);

test("Space is a click, additive with Shift, Ctrl or Cmd, or Shift and one of them, and Enter another act", () => {
  expect(press(" ")).toEqual({ act: "click", additive: false });
  for (const held of [
    ["shiftKey"],
    ["ctrlKey"],
    ["metaKey"],
    ["shiftKey", "ctrlKey"],
    ["shiftKey", "metaKey"],
  ] as const)
    expect(press(" ", ...held)).toEqual({ act: "click", additive: true });
  expect(press("Enter")).toEqual({ act: "enter" });
});

test.each([
  ["+", 1],
  ["=", 1],
  ["-", -1],
])(
  "%s zooms by %i, whether the keyboard writes it with Shift or not",
  (key, steps) => {
    expect(press(key)).toEqual({ act: "zoom", steps });
    expect(press(key, "shiftKey")).toEqual({ act: "zoom", steps });
  },
);

test("0 shows the whole graph, with Shift too, as a French keyboard writes it", () => {
  expect(press("0")).toEqual({ act: "whole" });
  expect(press("0", "shiftKey")).toEqual({ act: "whole" });
});

test.each<[string, Held[]]>([
  ["Escape", []],
  ["Tab", []],
  ["Home", []],
  ["a", []],
  ["constructor", []],
  ["Enter", ["shiftKey"]],
  [" ", ["altKey"]],
  ...["ArrowUp", "ArrowLeft", "Enter", "+", "=", "-", "0"].flatMap((key) =>
    (["ctrlKey", "metaKey", "altKey"] as const).map(
      (held): [string, Held[]] => [key, [held]],
    ),
  ),
])("%s with %j held is not the drawing's", (key, held) => {
  expect(press(key, ...held)).toBeUndefined();
});
