// What the button over the current node says of it, and what it does while the node is gone.
import { expect, test } from "vitest";
import { NODES, shown } from "../../test/graph-keys.ts";

test("the button of a selected node is pressed, and that of another one is not", () => {
  const { button, press } = shown({ selected: ["b"] });
  press(NODES[1]);
  expect(button().getAttribute("aria-pressed")).toBe("true");
  press(NODES[2]);
  expect(button().getAttribute("aria-pressed")).toBe("false");
});

test("the focus that comes back to a node that is gone, before another graph is drawn, tells of no node", async () => {
  const { heard, button, press, pass } = shown();
  press(NODES[2]);
  button().blur();
  await pass([{ id: "other", label: "Other" }]);
  button().focus();
  expect(heard).toEqual(["current c"]);
});
