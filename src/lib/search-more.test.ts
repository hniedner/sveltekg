// How many matches are shown at first, and "Show more", which leads to the rest.
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { GraphSearch, type GraphEdge, type GraphNode } from "./index.ts";

const cells = (count: number): GraphNode[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `c${i}`,
    label: `Cell ${i}`,
  }));
// From a hub to each, so that the query "cell" finds them by their relation alone
const links = (count: number): GraphEdge[] =>
  Array.from({ length: count }, (_, i) => ({
    source: "c0",
    target: `c${i}`,
    label: "cell link",
  }));

const field = () => screen.getByRole<HTMLInputElement>("combobox");
// Not by role: finding thousands of options that way takes the tests far too long
const all = (within: ParentNode = document) => [
  ...within.querySelectorAll<HTMLElement>("[role=option]"),
];
const text = (element: Element) =>
  element.textContent.replace(/\s+/g, " ").trim();
const texts = () => all().map(text);
const more = () => all().filter((one) => /^Show [\d,]+ more$/.test(text(one)));
const moreTexts = () => more().map(text);
const active = () => {
  const id = field().getAttribute("aria-activedescendant");
  return id ? text(document.getElementById(id)!) : null;
};
const press = (key: string, how: KeyboardEventInit = {}) =>
  fireEvent.keyDown(field(), { key, ...how });

async function type(value: string): Promise<void> {
  field().focus();
  await fireEvent.input(field(), { target: { value } });
}

async function pressMore(which = 0): Promise<void> {
  const option = more()[which];
  expect(option).toBeDefined();
  await fireEvent.pointerDown(option);
  await fireEvent.pointerUp(option);
  await fireEvent.click(option, { detail: 1 });
}

function open(props: Record<string, unknown>) {
  const onchoose = vi.fn<(node: GraphNode) => void>();
  const onchooseedge = vi.fn<(edge: GraphEdge) => void>();
  const view = render(GraphSearch, {
    ...{ nodes: [], onchoose },
    ...(props.edges ? { onchooseedge } : {}),
    ...props,
  });
  return { onchoose, onchooseedge, ...view };
}

test("every match can be reached: ten at first, then ten times as many, and at most 1,000 more at once", async () => {
  const nodes = cells(2300);
  const { onchoose } = open({ nodes });
  await type("cell");
  for (const [rows, next] of [
    [10, "Show 90 more"],
    [100, "Show 900 more"],
    [1000, /^Show 1,?000 more$/],
    [2000, "Show 300 more"],
  ] as const) {
    expect(all()).toHaveLength(rows + 1);
    expect(texts().at(-1)).toMatch(next);
    await pressMore();
  }
  expect(all()).toHaveLength(2300);
  expect(more()).toEqual([]);
  await fireEvent.click(all()[2299]);
  expect(onchoose).toHaveBeenCalledOnce();
  expect(onchoose.mock.calls[0][0]).toBe(nodes[2299]);
}, 30_000);

test("how many are shown is announced again when more have come", async () => {
  open({ nodes: cells(300) });
  await type("cell");
  await pressMore();
  expect(screen.getByRole("status").textContent).toMatch(/\b100\b.*\b300\b/);
});

test("a press on Show more chooses nothing, keeps the list open and makes the first new match active", async () => {
  const { onchoose } = open({ nodes: cells(30) });
  await type("cell");
  await pressMore();
  expect(all()).toHaveLength(30);
  expect(active()).toBe("Cell 10");
  expect(onchoose).not.toHaveBeenCalled();
});

test("Show more is reached by the arrows and taken by Enter; a held Enter does not choose the match it brings, the next one does", async () => {
  const nodes = cells(30);
  const { onchoose } = open({ nodes });
  await type("cell");
  await press("ArrowUp");
  expect(active()).toBe("Show 20 more");
  await press("Enter");
  expect(active()).toBe("Cell 10");
  await press("Enter", { repeat: true });
  await press("Enter", { repeat: true });
  expect(onchoose).not.toHaveBeenCalled();
  await press("Enter");
  expect(onchoose.mock.calls).toEqual([[nodes[10]]]);
});

test("each group ends with its own Show more, and pressing one adds to that group alone", async () => {
  const { onchoose, onchooseedge } = open({
    nodes: cells(200),
    edges: links(200),
  });
  await type("cell");
  const rows = () =>
    ["Nodes", "Edges"].map((name) => {
      const group = screen.queryByRole("group", { name });
      return group ? all(group).map(text) : [];
    });
  for (const group of rows()) {
    expect(group).toHaveLength(6);
    expect(group.at(-1)).toBe("Show 45 more");
  }
  await pressMore(1);
  const [ofNodes, ofEdges] = rows();
  expect(ofNodes).toHaveLength(6);
  expect(ofEdges).toHaveLength(51);
  expect(ofEdges.at(-1)).toBe("Show 150 more");
  expect(active()).toMatch(/^Cell 0\W+cell link\W+Cell 5$/);
  expect(onchoose).not.toHaveBeenCalled();
  expect(onchooseedge).not.toHaveBeenCalled();
});

test.each([
  ["both kinds have many", 40, 40, 5, 5],
  ["the nodes need two", 2, 40, 2, 8],
  ["the edges need two", 40, 2, 8, 2],
  ["there are no edges that match", 40, 0, 10, 0],
])(
  "ten are shown at first; where %s, what one kind does not need goes to the other",
  async (_, nodeCount, edgeCount, shownNodes, shownEdges) => {
    open({
      // The nodes of the edges are there, and only so many of all match
      nodes: cells(40).map((one, i) =>
        i < nodeCount ? one : { ...one, label: `Other ${i}` },
      ),
      edges: links(edgeCount),
    });
    await type("cell");
    const matches = (name: string) => {
      const group = screen.queryByRole("group", { name });
      return group
        ? within(group)
            .queryAllByRole("option")
            .filter((one) => !/^Show/.test(text(one))).length
        : 0;
    };
    expect([matches("Nodes"), matches("Edges")]).toEqual([
      shownNodes,
      shownEdges,
    ]);
  },
);

test("Page Down and Page Up go ten entries", async () => {
  open({ nodes: cells(30), limit: 30 });
  await type("cell");
  await press("ArrowDown");
  await press("PageDown");
  expect(active()).toBe("Cell 10");
  await press("PageDown");
  expect(active()).toBe("Cell 20");
  await press("PageUp");
  expect(active()).toBe("Cell 10");
});

test("another query shows ten again", async () => {
  open({ nodes: cells(300) });
  await type("cell");
  await pressMore();
  expect(all()).toHaveLength(101);
  await type("cell ");
  await type("cell 1");
  expect(all()).toHaveLength(11);
});

test("data that change while the list is open leave as many shown, and the active match that was beyond the first ten", async () => {
  const { rerender } = open({ nodes: cells(300) });
  await type("cell");
  await pressMore();
  expect(active()).toBe("Cell 10");
  await rerender({ nodes: cells(301) });
  expect(all()).toHaveLength(101);
  expect(active()).toBe("Cell 10");
});

test("the application replaces the words of Show more", async () => {
  open({
    nodes: cells(12),
    messages: { more: (count: number) => `Noch ${count}` },
  });
  await type("cell");
  expect(texts().at(-1)).toBe("Noch 2");
});

test.each([
  ["no text", { more: "A text" }],
  ["a function that answers nothing", { more: () => "" }],
])("with %s for Show more it keeps its own words", async (_, messages) => {
  open({ nodes: cells(12), messages });
  await type("cell");
  expect(texts().at(-1)).toBe("Show 2 more");
});

test("with tens of thousands of matches of both kinds, the page holds what is shown, however often more is asked for", async () => {
  open({ nodes: cells(30_000), edges: links(30_000) });
  await type("cell");
  expect(all()).toHaveLength(12);
  const added: number[] = [];
  for (let press = 0; press < 5; press += 1) {
    const before = all().length;
    await pressMore(0);
    added.push(all().length - before);
  }
  // The nodes' own: 5, 50, 500, 1,500, 2,500, 3,500
  expect(added).toEqual([45, 450, 1000, 1000, 1000]);
  expect(moreTexts()[1]).toBe("Show 45 more");
}, 60_000);

test.each([
  [0, 0],
  [1, 1],
  [2.5, 2],
  [null, 10],
  [undefined, 10],
  ["5", 5],
  [-1, 0],
  [Number.NaN, 0],
])("with a limit of %s there are %i matches at first", async (limit, count) => {
  open({ nodes: cells(12), limit });
  await type("cell");
  expect(texts().filter((row) => !row.startsWith("Show"))).toHaveLength(count);
  // A limit of 0 is a list that is not wanted
  expect(more()).toHaveLength(count === 0 ? 0 : 1);
});

test("a limit of 1 still shows one of each kind", async () => {
  open({ nodes: cells(3), edges: links(3), limit: 1 });
  await type("cell");
  expect(texts()).toHaveLength(4);
});

test("the active match stays when the edges come while the list is open, and the nodes that are there stay too", async () => {
  const { rerender } = open({ nodes: cells(20), edges: [] });
  await type("cell");
  for (let i = 0; i < 8; i += 1) await press("ArrowDown");
  expect(active()).toBe("Cell 7");
  await rerender({ edges: links(20) });
  expect(active()).toBe("Cell 7");
  const [ofNodes, ofEdges] = ["Nodes", "Edges"].map((name) =>
    all(screen.getByRole("group", { name })),
  );
  expect(ofNodes).toHaveLength(11);
  expect(ofEdges.length).toBeGreaterThan(1);
});
