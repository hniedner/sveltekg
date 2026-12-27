// What the search says and lists of nodes and edges, beside what search-edges.test.ts and search-more.test.ts hold.
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { GraphSearch, type GraphEdge, type GraphNode } from "./index.ts";

afterEach(() => vi.restoreAllMocks());

// The first `matching` are cells, which the query "cell" finds, the others only ends of edges
const nodesOf = (count: number, matching = count): GraphNode[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `c${i}`,
    label: `${i < matching ? "Cell" : "Other"} ${i}`,
  }));
const links = (count: number, label = "cell link"): GraphEdge[] =>
  Array.from({ length: count }, (_, i) => ({
    source: "c0",
    target: `c${i}`,
    label,
  }));

const field = () => screen.getByRole<HTMLInputElement>("combobox");
const read = (element: Element) =>
  element.textContent.replace(/[→←]/g, " ").replace(/\s+/g, " ").trim();
const inGroup = (name: string) =>
  within(screen.getByRole("group", { name })).getAllByRole("option").map(read);
const active = () => {
  const id = field().getAttribute("aria-activedescendant");
  return id ? read(document.getElementById(id)!) : null;
};
const said = () => screen.getByRole("status").textContent.trim();
const press = (key: string) => fireEvent.keyDown(field(), { key });

async function type(value: string): Promise<void> {
  field().focus();
  await fireEvent.input(field(), { target: { value } });
}

function open(props: Record<string, unknown>) {
  return render(GraphSearch, {
    ...{ nodes: nodesOf(2), onchoose: vi.fn() },
    ...(props.edges ? { onchooseedge: vi.fn() } : {}),
    ...props,
  });
}

test.each([
  ["edges nobody hears of", { edges: links(2), onchooseedge: undefined }],
  ["a listener for edges but no edges", { onchooseedge: vi.fn() }],
])("with %s, the search is for nodes alone", async (_, props) => {
  open(props);
  expect(field().labels?.[0].textContent).toBe("Find a node");
  await type("link");
  expect(screen.queryAllByRole("option")).toEqual([]);
  expect(said()).toBe("No node found");
});

test("without edges the matches stand in the list itself, with no list or group between", async () => {
  open({});
  await type("cell");
  const between = screen.getAllByRole("option")[0].parentElement!;
  expect(between.parentElement).toBe(screen.getByRole("listbox"));
  expect(screen.getAllByRole("presentation")).toContain(between);
});

test("a search that is not asked reads none of the data, before the first letter and after Escape", async () => {
  let reads = 0;
  const counted = () =>
    nodesOf(3).map(
      (node) =>
        new Proxy(node, {
          get: (of, key) => {
            reads += 1;
            return Reflect.get(of, key) as unknown;
          },
        }),
    );
  const { rerender } = open({ nodes: counted() });
  expect(reads).toBe(0);
  await type("cell");
  expect(reads).toBeGreaterThan(0);
  await press("Escape");
  reads = 0;
  await rerender({ nodes: counted() });
  expect(reads).toBe(0);
});

test("the count of the nodes and that of the edges are said apart", async () => {
  open({
    edges: links(2),
    messages: { count: () => "two nodes", countEdges: () => "two edges" },
  });
  await type("cell");
  expect(said()).toMatch(/^two nodes\W+\s+two edges$/);
});

test("going on through the list does not ask the application for its counts again", async () => {
  const count = vi.fn((shown: number, total: number) => `${shown}/${total}`);
  open({ nodes: nodesOf(3), messages: { count } });
  await type("cell");
  await press("ArrowDown");
  count.mockClear();
  await press("ArrowDown");
  await press("ArrowDown");
  expect(active()).toBe("Cell 2");
  expect(count).not.toHaveBeenCalled();
});

test("edges that come while the list is open, once gone into, stay as many when more nodes come", async () => {
  const { rerender } = open({
    nodes: nodesOf(20, 2),
    edges: [],
    onchooseedge: vi.fn(),
  });
  await type("cell");
  await press("ArrowDown");
  await rerender({ edges: links(20) });
  for (let step = 0; step < 9; step += 1) await press("ArrowDown");
  const eighth = "Cell 0 cell link Other 7";
  expect(active()).toBe(eighth);
  // All nodes match now, which at first would leave the edges but five of the ten
  await rerender({ nodes: nodesOf(20) });
  expect(inGroup("Edges")).toHaveLength(9);
  expect(active()).toBe("Cell 0 cell link Cell 7");
});

test("Show more of the edges adds as many as it says, also where fewer nodes are shown", async () => {
  open({ nodes: nodesOf(40, 2), edges: links(40) });
  await type("cell");
  expect(inGroup("Edges").at(-1)).toBe("Show 32 more");
  await fireEvent.click(screen.getByRole("option", { name: "Show 32 more" }));
  expect(inGroup("Edges")).toHaveLength(40);
  expect(inGroup("Nodes")).toHaveLength(2);
});

test("the first match that Show more brings is the one brought into view", async () => {
  const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
  open({ nodes: nodesOf(30) });
  await type("cell");
  await fireEvent.click(screen.getByRole("option", { name: "Show 20 more" }));
  expect(scrolled.mock.contexts).toEqual([
    screen.getByRole("option", { name: "Cell 10" }),
  ]);
});

test("an edge found across its line does not say its type beside it", async () => {
  open({
    nodes: nodesOf(2),
    edges: [{ source: "c0", target: "c1", label: "drains", type: "po" }],
    typeLabels: { edge: { po: "is part of" } },
  });
  await type("0 drains");
  expect(inGroup("Edges")).toEqual(["Cell 0 drains Cell 1"]);
});

test("a relation that many edges have is made ready for the search once, not at each of them", async () => {
  // Each letter typed reads all edges: what is done at each would add up with the length of a text
  const relation = "supplies with blood";
  const readied = vi.spyOn(String.prototype, "normalize");
  const times = async (edges: number) => {
    const { unmount } = open({
      nodes: nodesOf(200),
      edges: links(edges, relation),
    });
    readied.mockClear();
    await type("blood");
    const count = readied.mock.contexts.filter(
      (text) => String(text) === relation,
    ).length;
    unmount();
    return count;
  };
  const few = await times(20);
  expect(few).toBeGreaterThan(0);
  expect(await times(200)).toBe(few);
});

test('"Case sensitive" finds nothing, and fails at nothing, where a name begins with a letter whose accent stands beside it', async () => {
  // A small g with a tilde, which Unicode has in two characters alone
  open({ nodes: [{ id: "a", label: "g\u0303uarani" }], switches: true });
  await fireEvent.click(
    screen.getByRole("checkbox", { name: "Case sensitive" }),
  );
  await type("zz");
  expect(screen.queryAllByRole("option")).toEqual([]);
  expect(said()).toBe("No node found");
});
