// The entries of the graph as text and how it opens by itself. What the text says: GraphView.test.ts
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { expect, test, vi } from "vitest";
import { edges, nodes } from "../../test/drawn-graph.ts";
import type { GraphData } from "./data.ts";
import GraphText from "./GraphText.svelte";
import { DEFAULT_MESSAGES } from "./messages.ts";

const PROPS = {
  data: { nodes, edges },
  words: DEFAULT_MESSAGES,
  edgeLabels: undefined,
  typed: false,
  selected: undefined,
  onclick: undefined,
  onmenu: undefined,
  asked: undefined,
  onask: () => {},
  alone: true,
};

// Without a drawing beside it, and with a view that keeps whether it is to be open
function alone(data: GraphData = { nodes, edges }) {
  const onask = vi.fn((asked: boolean) => void view.rerender({ asked }));
  const view = render(GraphText, { ...PROPS, data, onask });
  const text = document.querySelector("details")!;
  return { onask, text, ...view };
}
const entries = () => [...document.querySelectorAll(".skg-item")];
const link = (relation: string, name: string) =>
  within(screen.getByRole("group", { name: relation })).getByRole("button", {
    name,
  });

test("a node named in another's entry moves the focus to its own entry", async () => {
  alone();
  await fireEvent.click(link("part_of:", "Chest"));
  await vi.waitFor(() => expect(document.activeElement).toBe(entries()[2]));
});

test("a link is called by its node alone, in a group that is called by the relation", () => {
  alone();
  const names: string[] = [];
  within(entries()[0] as HTMLElement).getAllByRole("button", {
    name: (name) => names.push(name) > 0,
  });
  expect(names).toEqual(["Organ", "Chest"]);
  expect(link("is_a:", "Organ")).toBeDefined();
});

// A star has a link in each entry, and one in the middle's to each of the others
const star = (size: number): GraphData => ({
  nodes: Array.from({ length: size }, (_, i) => ({
    id: `n${i}`,
    label: `Node ${i}`,
  })),
  edges: Array.from({ length: size - 1 }, (_, i) => ({
    source: `n${i + 1}`,
    target: "n0",
  })),
});
const stops = () =>
  [...document.querySelectorAll<HTMLElement>("summary, button")].filter(
    ({ tabIndex }) => tabIndex >= 0,
  );
const jump = (name: RegExp) => screen.queryByRole("button", { name });

test("in a long text a button before the entries leads past them, and one after them back to where it is closed", async () => {
  alone(star(20));
  const all = stops();
  const [summary, first] = all;
  expect(first).toBe(jump(/end of the text/));
  await fireEvent.click(first);
  const last = all.at(-1);
  expect(document.activeElement).toBe(last);
  expect(last).toBe(jump(/start of the text/));
  await fireEvent.click(last!);
  expect(document.activeElement).toBe(summary);
});

test("a short text has no buttons to jump, which would only be more to pass", () => {
  alone(star(5));
  expect(jump(/end of the text/)).toBeNull();
  expect(jump(/start of the text/)).toBeNull();
});

test("a button to jump that goes under the focus, as the text is short by now, gives it to the list, and no key closes the text", async () => {
  const { rerender } = alone(star(20));
  jump(/end of the text/)!.focus();
  await rerender({ data: star(5) });
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(document.querySelector(".skg-list")),
  );
});

test("the buttons of the nodes make a text long too", () => {
  render(GraphText, {
    ...PROPS,
    data: { nodes: star(30).nodes, edges: [] },
    onclick: () => {},
  });
  expect(jump(/end of the text/)).not.toBeNull();
});

test("the entry of a node without edges has no list, which would be read as an empty one", () => {
  alone({ nodes, edges: edges.slice(0, 1) });
  expect(entries().map((entry) => entry.querySelector("ul") !== null)).toEqual([
    true,
    true,
    false,
  ]);
});

test("a graph opens by itself up to 10,000 nodes and edges together", () => {
  const many = Array.from({ length: 9_999 }, (_, i) => ({
    id: `n${i}`,
    label: "",
  }));
  const loop = { source: "n0", target: "n0" };
  const last = alone({ nodes: many, edges: [loop] });
  expect(last.text.open).toBe(true);
  last.unmount();
  expect(alone({ nodes: many, edges: [loop, loop] }).text.open).toBe(false);
  // So many entries take a second
}, 30_000);

test("many edges are enough for a graph not to open by itself", () => {
  const many = Array.from({ length: 10_000 }, () => edges[0]);
  expect(alone({ nodes, edges: many }).text.open).toBe(false);
});

test("a very long name is written out in its own entry, and not once more for every edge", () => {
  const long = "Lymph node ".repeat(2_000).trim();
  const rest = Array.from({ length: 300 }, (_, i) => ({
    id: `n${i}`,
    label: `Node ${i}`,
  }));
  const { text } = alone({
    nodes: [{ id: "long", label: long }, ...rest],
    edges: rest.map(({ id }) => ({ source: "long", target: id })),
  });
  expect(entries()[0].textContent).toContain(long);
  // Of each of the others that lead to it, its beginning
  expect(entries()[1].textContent).toContain("Lymph node Lymph node");
  expect(text.outerHTML.length).toBeLessThan(20 * long.length);
});

test("a text that has opened by itself is not taken for one that the user has opened", async () => {
  const { onask, text } = alone();
  expect(text.open).toBe(true);
  // As the browser tells of it
  await fireEvent(text, new Event("toggle"));
  expect(onask).not.toHaveBeenCalled();
  text.open = false;
  await fireEvent(text, new Event("toggle"));
  expect(onask.mock.calls).toEqual([[false]]);
});

// An application that empties its graph and takes the view away in one go
test("a text that is emptied under the focus and taken away at once gives the focus to nothing, without an error", async () => {
  const unhandled: unknown[] = [];
  const hear = (reason: unknown) => void unhandled.push(reason);
  process.on("unhandledRejection", hear);
  const { rerender, unmount } = render(GraphText, {
    ...PROPS,
    onclick: () => {},
    asked: true,
  });
  document.querySelector<HTMLElement>(".skg-name")!.focus();
  try {
    const gone = rerender({ data: { nodes: [], edges: [] } });
    flushSync();
    unmount();
    await gone;
    // What was handed on runs after the update, and a rejection is told of in a later task
    await new Promise((done) => setTimeout(done));
  } finally {
    process.off("unhandledRejection", hear);
  }
  expect(unhandled).toEqual([]);
  expect(document.activeElement).toBe(document.body);
});

// A link of an entry and each button of a node is one stop
test.each([
  ["a menu each, 20 nodes", 20, undefined, () => {}, false],
  ["a menu each, 21 nodes", 21, undefined, () => {}, true],
  ["a name to click each, 20 nodes", 20, () => {}, undefined, false],
  ["both, 11 nodes", 11, () => {}, () => {}, true],
  ["neither, 30 nodes", 30, undefined, undefined, false],
])(
  "a text has its buttons to jump from more than 20 Tab stops on: %s",
  (_, size, onclick, onmenu, long) => {
    const data = { nodes: star(size).nodes, edges: [] };
    render(GraphText, { ...PROPS, data, onclick, onmenu });
    expect(jump(/end of the text/) !== null).toBe(long);
  },
);

test("a text that is closed does not go through the graph, which may be very large", () => {
  let read = 0;
  const counted = {
    get source() {
      read += 1;
      return "a";
    },
    target: "a",
  };
  const data = { nodes: [{ id: "a", label: "Heart" }], edges: [counted] };
  render(GraphText, { ...PROPS, data, asked: false });
  expect(read).toBe(0);
});

// What it is called in the entry of another node, at whose end of an edge it is
const linkedAs = (label: string) => {
  alone({
    nodes: [
      { id: "a", label },
      { id: "b", label: "Chest" },
    ],
    edges: [{ source: "b", target: "a" }],
  });
  return entries()[1].querySelector(".skg-link")!.textContent.trim();
};

// As a database pads a column of a fixed width
test("a name that is padded with blanks is written without them, and without an ellipsis", () => {
  expect(linkedAs(`Heart${" ".repeat(250)}`)).toBe("Heart");
});

test("a label of which nothing is seen as far as it is read is named like none, and no link is empty", () => {
  expect(linkedAs(`${"\u200B".repeat(1_000)}Heart`)).toBe(
    DEFAULT_MESSAGES.node("", undefined),
  );
});

// The stylesheet gives it the whole place by this
test.each([true, false])(
  "a text says to the stylesheet whether there is no drawing beside it: %s",
  (isAlone) => {
    render(GraphText, { ...PROPS, alone: isAlone });
    const { classList } = document.querySelector("details")!;
    expect(classList.contains("skg-alone")).toBe(isAlone);
  },
);
