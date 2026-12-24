// What the clicks the drawing library tells of are to the application. It calls any second release within its time a
// double click, also after a drag and on another node.
import { expect, test, vi } from "vitest";
import { Pointer, type Target } from "./pointer.ts";

const heart = { id: "heart", label: "Heart" };
const lung = { id: "lung", label: "Lung" };
const here = { x: 10, y: 10 };
const event = new MouseEvent("click");

function pointer(handled = true) {
  const heard: string[] = [];
  const it = new Pointer({
    click: (node, { additive }) =>
      heard.push(`click ${node.id}${additive ? " additive" : ""}`),
    dblclick: (node) => {
      heard.push(`double click ${node.id}`);
      return handled;
    },
    background: () => heard.push("background"),
  });
  const click = (target: Target, pressed = here, released = pressed) => {
    it.press(pressed);
    it.click(target, released, event);
  };
  const double = (target: Target, pressed = here, released = pressed) => {
    it.press(pressed);
    it.double(target, released, event, () => heard.push("no zoom"));
  };
  return { it, heard, click, double };
}

test.each([
  [{}, "click heart"],
  [{ ctrlKey: true }, "click heart additive"],
  [{ metaKey: true }, "click heart additive"],
  [{ shiftKey: true }, "click heart additive"],
  [{ altKey: true }, "click heart"],
])("a click with %j is a %s", (keys, expected) => {
  const { it, heard } = pointer();
  it.press(here);
  it.click(heart, here, new MouseEvent("click", keys));
  expect(heard).toEqual([expected]);
});

test("a click beside the nodes is one on the background, a click on an edge is none", () => {
  const { heard, click } = pointer();
  click("background");
  click("edge");
  expect(heard).toEqual(["background"]);
});

test.each([
  [true, ["click heart", "click heart", "double click heart", "no zoom"]],
  [false, ["click heart", "click heart", "double click heart"]],
])(
  "a double click on a node is its two clicks and the double click; it zooms only where nobody listens (listens: %s)",
  (handled, expected) => {
    const { heard, click, double } = pointer(handled);
    click(heart);
    double(heart);
    expect(heard).toEqual(expected);
  },
);

test.each([
  [{}, false],
  [{ ctrlKey: true }, true],
  [{ metaKey: true }, true],
  [{ shiftKey: true }, true],
])(
  "a double click whose second click has %j is told with additive %s",
  (keys, additive) => {
    const dblclick = vi.fn(() => true);
    const it = new Pointer({ click: vi.fn(), dblclick, background: vi.fn() });
    it.press(here);
    it.click(heart, here, event);
    it.press(here);
    it.double(heart, here, new MouseEvent("click", keys), vi.fn());
    expect(dblclick.mock.calls).toEqual([[heart, { additive }]]);
  },
);

test("a double click beside the nodes is two clicks there, and zooms", () => {
  const { heard, click, double } = pointer();
  click("background");
  double("background");
  expect(heard).toEqual(["background", "background"]);
});

test.each<[string, Target, Target, string[]]>([
  ["another node", heart, lung, ["click heart", "click lung", "no zoom"]],
  [
    "the background",
    heart,
    "background",
    ["click heart", "background", "no zoom"],
  ],
  ["an edge", "background", "edge", ["background", "no zoom"]],
])(
  "a quick click on %s is a click of its own",
  (_, first, second, expected) => {
    const { heard, click, double } = pointer();
    click(first);
    double(second);
    expect(heard).toEqual(expected);
  },
);

test.each<[Target, string[]]>([
  [heart, ["click heart", "no zoom"]],
  ["background", ["background", "no zoom"]],
])("a drag right after a click is no second click", (target, expected) => {
  const { heard, click, double } = pointer();
  click(target);
  double(target, here, { x: 40, y: 10 });
  expect(heard).toEqual(expected);
});

test("two quick drags are no double click, and zoom nothing", () => {
  const { it: pointed, heard, double } = pointer();
  pointed.press(here);
  double(heart, here, { x: 40, y: 10 });
  expect(heard).toEqual(["no zoom"]);
});

test("a node is the same one in new data, as when the application answers the first click with a change", () => {
  const { heard, click, double } = pointer();
  click(heart);
  double({ ...heart });
  expect(heard).toEqual([
    "click heart",
    "click heart",
    "double click heart",
    "no zoom",
  ]);
});

test.each<[Target, string]>([
  [heart, "click heart"],
  ["background", "background"],
])(
  "a click, a drag and a quick click after it are two clicks and no double click",
  (target, clicked) => {
    const { it: pointed, heard, click, double } = pointer();
    click(target);
    // The library tells of no click at the end of a drag, but counts it
    pointed.press(here);
    double(target);
    expect(heard).toEqual([clicked, clicked, "no zoom"]);
  },
);

test("a drag of so few movements that the library takes it for a click is none", () => {
  const { heard, click } = pointer();
  click("background", here, { x: 110, y: 10 });
  click(heart, here, { x: 10, y: 110 });
  expect(heard).toEqual([]);
});

test("a finger that rolls by 9 pixels still taps", () => {
  const { heard, click } = pointer();
  click(heart, here, { x: 19, y: 10 });
  expect(heard).toEqual(["click heart"]);
});

test("a click is that of the node that was pressed, as it is by then, whatever is there when the pointer is let go", () => {
  const { it, heard } = pointer();
  const release = (now: () => typeof heart | undefined) => {
    it.press(here, { now });
    it.double(lung, here, event, () => heard.push("no zoom"));
  };
  const renamed = { ...heart, label: "The heart" };
  release(() => renamed);
  release(() => renamed);
  // It is gone
  release(() => undefined);
  expect(heard).toEqual([
    "click heart",
    "no zoom",
    "click heart",
    "double click heart",
    "no zoom",
    "no zoom",
  ]);
});

test("a press that is told once more is on what it was on, though the drawing has moved in between", () => {
  const { it, heard } = pointer();
  expect(it.press(here, { node: heart, now: () => heart }).node).toBe(heart);
  it.again();
  expect(it.press(here, { node: lung, now: () => lung }).node).toBe(heart);
  it.click("background", here, event);
  expect(it.press(here, { node: lung, now: () => lung }).node).toBe(lung);
  expect(heard).toEqual(["click heart"]);
});

test("a press that is told once more is one: the click after it is the second of a double click", () => {
  const { it, heard, click } = pointer();
  click(heart);
  it.press(here);
  it.again();
  it.press(here);
  it.double(heart, here, event, () => heard.push("no zoom"));
  expect(heard).toEqual([
    "click heart",
    "click heart",
    "double click heart",
    "no zoom",
  ]);
});
