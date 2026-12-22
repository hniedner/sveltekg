// What the clicks the drawing library tells of are to the application. It calls any second release within its time a
// double click, also after a drag and on another node.
import { expect, test } from "vitest";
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
  const click = (target: Target, at = here) => {
    it.press(at);
    it.click(target, event);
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
  it.click(heart, new MouseEvent("click", keys));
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
