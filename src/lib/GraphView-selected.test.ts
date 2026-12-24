// Where the names in the text are no buttons, a selected node's entry says in words that it is selected. Where they are
// buttons, their pressed state says it, and nothing says it a second time.
import { render, screen, waitFor } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { edges, nodes } from "../../test/drawn-graph.ts";
import { ownButton } from "../../test/text-buttons.ts";
import { GraphView } from "./index.ts";

const graph = { nodes, edges, label: "Anatomy", selected: ["a", "c"] };

// Without a drawing, as in jsdom, the text is open
async function entries(): Promise<Element[]> {
  await waitFor(() =>
    expect(document.querySelectorAll("details > ul > li")).toHaveLength(3),
  );
  return [...document.querySelectorAll("details > ul > li")];
}

// What an entry says of its own node: without its buttons for a menu and its list of edges
const own = (entry: Element) => {
  const copy = entry.cloneNode(true) as Element;
  copy.querySelectorAll("ul, [aria-haspopup]").forEach((part) => part.remove());
  return copy.textContent.replace(/\s+/g, " ").trim();
};

test.each([
  ["by default", undefined, ["Heart, selected", "Organ", "Chest, selected"]],
  [
    "in the application's words",
    { selected: (name: string) => `${name} is chosen` },
    ["Heart is chosen", "Organ", "Chest is chosen"],
  ],
])(
  "without onnodeclick the entries of the selected nodes say so %s",
  async (_, messages, says) => {
    render(GraphView, { ...graph, messages });
    expect((await entries()).map(own)).toEqual(says);
  },
);

test("the button for a selected node's menu is named by the node's name alone", async () => {
  render(GraphView, { ...graph, onnodecontextmenu: () => {} });
  expect((await entries()).map(own)[0]).toBe("Heart, selected");
  expect(
    screen.getByRole("button", { name: "Actions for Heart" }),
  ).toBeTruthy();
});

test("with onnodeclick the pressed button alone says that its node is selected", async () => {
  render(GraphView, {
    ...graph,
    onnodeclick: () => {},
    onnodecontextmenu: () => {},
    messages: { selected: (name: string) => `${name} is chosen` },
  });
  expect((await entries()).map(own)).toEqual(["Heart", "Organ", "Chest"]);
  const heart = ownButton("Heart")!;
  expect(heart.getAttribute("aria-pressed")).toBe("true");
  const page = document.body.innerHTML;
  expect(page).not.toMatch(/selected|is chosen/i);
});
