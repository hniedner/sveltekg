// A list prop that is no list, as an error's answer, counts as none or as not given, and nothing throws.
import { fireEvent, render, waitFor } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import {
  findNodes,
  GraphLayoutChooser,
  GraphLegend,
  GraphMenu,
  GraphSearch,
  GraphView,
  type DataIssue,
  type GraphViewProps,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NODES = [
  { id: "a", label: "Heart", type: "organ" },
  { id: "b", label: "Aorta", type: "vessel" },
];
const EDGES = [{ source: "a", target: "b", type: "part_of" }];
const GRAPH = { nodes: NODES, edges: EDGES, label: "Anatomy" };

const told = () => vi.fn<(issue: DataIssue) => void>();
const heard = (ondataissue: ReturnType<typeof told>) =>
  ondataissue.mock.calls.map(([issue]) => issue);
const page = () => document.body.textContent.replace(/\s+/g, " ").trim();
const legendOf = (container: Element) =>
  [...container.querySelectorAll(".skg-entry")].map((entry) =>
    entry.textContent.trim(),
  );
const nothing = () => undefined;

// Values that are no lists: an object as an error's, a number, and a text, which is not a list of its letters
const NO_LISTS: unknown[] = [{ error: "x" }, 5, "ab"];
const WHEN = ["at first", "in an update"] as const;
const cases = NO_LISTS.flatMap((value) =>
  WHEN.map((when) => [value, when] as const),
);

/** Renders with the props, or with those that will do and then with them */
async function given(
  props: object,
  when: (typeof WHEN)[number],
  good: object,
): Promise<void> {
  if (when === "at first") {
    expect(() => render(GraphView, props as GraphViewProps)).not.toThrow();
  } else {
    const { rerender } = render(GraphView, good as GraphViewProps);
    await expect(rerender(props)).resolves.not.toThrow();
  }
  flushSync();
}

test.each(cases)(
  "nodes of %o are no nodes, told once as one unusable record, %s",
  async (value, when) => {
    const ondataissue = told();
    const props = { nodes: value, edges: [], label: "Anatomy", ondataissue };
    await given(props, when, { ...GRAPH, edges: [], ondataissue });
    expect(page()).toBe("No graph to show");
    expect(heard(ondataissue)).toEqual([
      { kind: "unusable-node", node: value },
    ]);
  },
);

test.each(cases)(
  "edges of %o are no edges, told once as one unusable record, %s",
  async (value, when) => {
    const ondataissue = told();
    const props = { ...GRAPH, edges: value, ondataissue };
    await given(props, when, { ...GRAPH, ondataissue });
    expect(document.querySelector("summary")!.textContent.trim()).toBe(
      "Graph as text: 2 nodes, 0 edges",
    );
    expect(heard(ondataissue)).toEqual([
      { kind: "unusable-edge", edge: value },
    ]);
  },
);

test.each([null, undefined])(
  "nodes and edges of %s are no data, and nothing is told",
  (none) => {
    const ondataissue = told();
    render(GraphView, {
      ...{ nodes: none as never, edges: none as never },
      ...{ label: "Anatomy", ondataissue },
    });
    flushSync();
    expect(page()).toBe("No graph to show");
    expect(heard(ondataissue)).toEqual([]);
  },
);

// "a" is a text, and the id of a node too
const NOT_LISTS: unknown[] = [{ error: "x" }, 5, "a"];

test.each(NOT_LISTS)(
  "selected of %o is as not given, in the text",
  async (selected) => {
    expect(() =>
      render(GraphView, {
        ...GRAPH,
        selected: selected as never,
        onnodeclick: nothing,
      }),
    ).not.toThrow();
    await fireEvent.click(document.querySelector("summary")!);
    expect(document.querySelectorAll(".skg-name")).toHaveLength(2);
    expect(document.querySelectorAll("[aria-pressed]")).toHaveLength(0);
  },
);

test.each(NOT_LISTS)(
  "selected of %o is as not given, in the drawing",
  async (selected) => {
    const drawn = await drawnGraph({ selected: selected as never });
    // The button on the current node has a name once the graph is taken up
    await waitFor(() =>
      expect(
        document
          .querySelector("button.skg-current")
          ?.getAttribute("aria-label"),
      ).toBeTruthy(),
    );
    expect(drawn.marked().selected).toEqual([]);
  },
);

test.each(NOT_LISTS)(
  "nodeTypes, edgeTypes and what is hidden of %o are as not given to the legend",
  (value) => {
    const list = value as never;
    let container: Element | undefined;
    expect(() => {
      ({ container } = render(GraphLegend, {
        graphStyle: { nodeTypes: { a: {} }, edgeTypes: { part_of: {} } },
        nodeTypes: list,
        edgeTypes: list,
        hidden: { node: list, edge: list },
        ontoggle: nothing,
      }));
    }).not.toThrow();
    expect(legendOf(container!)).toEqual(["a", "part_of"]);
    expect(container!.querySelectorAll("[aria-pressed=false]")).toHaveLength(0);
  },
);

test.each(NOT_LISTS)(
  "the search and findNodes take nodes of %o for none",
  async (value) => {
    const nodes = value as never;
    expect(() => findNodes(nodes, "a")).not.toThrow();
    expect(findNodes(nodes, "a")).toEqual({ matches: [], total: 0 });
    let container: Element | undefined;
    expect(() => {
      ({ container } = render(GraphSearch, { nodes, onchoose: nothing }));
    }).not.toThrow();
    await fireEvent.input(container!.querySelector("input")!, {
      target: { value: "a" },
    });
    expect(container!.textContent).toContain("No node found");
  },
);

test.each(NOT_LISTS)(
  "a menu with items of %o and a chooser with such layouts offer none",
  (value) => {
    const list = value as never;
    expect(() => {
      render(GraphMenu, {
        ...{ at: { x: 0, y: 0 }, items: list },
        ...{ label: "Heart", onclose: nothing },
      });
      render(GraphLayoutChooser, {
        ...{ layouts: list, layout: undefined, onchoose: nothing },
      });
    }).not.toThrow();
    expect(document.querySelectorAll("[role=menuitem]")).toHaveLength(0);
    // The empty one that stands for no choice is no offer
    expect(document.querySelectorAll("option:not([hidden])")).toHaveLength(0);
  },
);

test.each(NOT_LISTS)("fitNodes with ids of %o moves nothing", async (value) => {
  const drawn = await drawnGraph({ nodes: NODES, edges: EDGES });
  drawn.since();
  expect(() => {
    drawn.graph.fitNodes(value as never);
    flushSync();
  }).not.toThrow();
  expect(drawn.since().filter((what) => /fit|to |zoom/.test(what))).toEqual([]);
});

test("a Set of nodes is drawn and searched, and a Set of ids is selected", async () => {
  const nodes = new Set(NODES) as never;
  render(GraphView, {
    ...{ ...GRAPH, nodes, selected: new Set(["b"]) as never },
    onnodeclick: nothing,
  });
  await waitFor(() =>
    expect(document.querySelector("summary")!.textContent.trim()).toBe(
      "Graph as text: 2 nodes, 1 edge",
    ),
  );
  await fireEvent.click(document.querySelector("summary")!);
  const pressed = [...document.querySelectorAll("[aria-pressed=true]")];
  expect(pressed.map((one) => one.textContent.trim())).toEqual([
    "Aorta, vessel",
  ]);
  expect(findNodes(nodes, "a").total).toBe(2);
});
