// The search over edges as well as nodes. Show more is search-more.test.ts, a real browser is
// site/browser/search-edges.spec.ts.
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { unusable } from "../../test/unusable-words.ts";
import { GraphSearch, type GraphEdge, type GraphNode } from "./index.ts";

const node = (id: string, label: string): GraphNode => ({ id, label });
const edge = (
  source: string,
  target: string,
  label?: string,
  type?: string,
): GraphEdge => ({ source, target, label, type });

const nodes = [
  node("mv", "Mitral valve"),
  node("av", "Aortic valve"),
  node("h", "Heart"),
  node("li", "Liver"),
  node("ha", "Hepatic artery"),
];
const edges = [
  edge("mv", "h", "part of"),
  edge("av", "h", "part of"),
  edge("ha", "li", "supplies"),
  edge("li", "li", "regulates"),
];
const MITRAL = "Mitral valve part of Heart";
const AORTIC = "Aortic valve part of Heart";
const SUPPLIES = "Hepatic artery supplies Liver";

const field = () => screen.getByRole<HTMLInputElement>("combobox");
// What an option reads, without the arrows between its parts
const read = (element: Element) =>
  element.textContent.replace(/[→←]/g, " ").replace(/\s+/g, " ").trim();
const options = () => screen.queryAllByRole("option").map(read);
const inGroup = (name: string) => {
  const group = screen.queryByRole("group", { name });
  return group ? within(group).queryAllByRole("option").map(read) : undefined;
};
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

function open(more: Record<string, unknown> = {}) {
  const onchoose = vi.fn<(node: GraphNode) => void>();
  const onchooseedge = vi.fn<(edge: GraphEdge) => void>();
  const view = render(GraphSearch, {
    ...{ nodes, edges, onchoose, onchooseedge },
    ...more,
  });
  return { onchoose, onchooseedge, ...view };
}

test("with edges to search, the field is labelled for both", () => {
  open();
  expect(field().labels?.[0].textContent).toBe("Find a node or an edge");
});

test("an edge is found by its label, in any case and with or without accents", async () => {
  open({ edges: [edge("ha", "li", "Süpplies")] });
  await type("SUPP");
  expect(options()).toEqual(["Hepatic artery Süpplies Liver"]);
});

test.each([
  [
    "that has no label",
    undefined,
    "is part of",
    "Mitral valve is part of Heart",
  ],
  // Or nobody could tell why it is there
  [
    "that has a label too, which then says its type as well,",
    "drains",
    "is part",
    "Mitral valve drains Heart (is part of)",
  ],
])(
  "an edge %s is found by the words for its type",
  async (_, label, query, line) => {
    open({
      edges: [edge("mv", "h", label, "po")],
      typeLabels: { edge: { po: "is part of" } },
    });
    await type(query);
    expect(options()).toEqual([line]);
  },
);

test("a node's name alone lists none of its edges, and a query that runs on into the relation, or out of it, lists them", async () => {
  open();
  await type("liver");
  expect(options()).toEqual(["Liver"]);
  await type("heart");
  expect(options()).toEqual(["Heart"]);
  await type("part of hea");
  expect(options()).toEqual([MITRAL, AORTIC]);
  await type("mitral valve part");
  expect(options()).toEqual([MITRAL]);
});

test("an edge is named by its source, relation and target, without the arrows", async () => {
  open();
  await type("supplies");
  expect(
    screen.queryByRole("option", {
      name: /^Hepatic artery\s+supplies\s+Liver$/,
    }),
  ).not.toBeNull();
});

test("each part of an edge is kept apart from the others' direction of reading, and a node without a name is its id", async () => {
  open({
    nodes: [node("x3", "\u200B"), node("rl", "ab\u202Edef\u202C")],
    edges: [edge("x3", "rl", "joins")],
  });
  await type("joins");
  const parts = screen
    .queryAllByRole("option")
    .flatMap((option) => [...option.querySelectorAll("bdi")])
    .map(({ textContent }) => textContent);
  expect(parts).toEqual(["x3", "joins", "ab\u202Edef\u202C"]);
});

test("nodes come first, then edges, each in a group under its heading; a kind without a match has none", async () => {
  open();
  await type("art");
  expect(inGroup("Nodes")).toEqual(["Hepatic artery", "Heart"]);
  expect(inGroup("Edges")).toEqual([MITRAL, AORTIC]);
  expect(options()).toEqual(["Hepatic artery", "Heart", MITRAL, AORTIC]);
  await type("liver");
  expect(inGroup("Nodes")).toEqual(["Liver"]);
  expect(screen.queryByRole("group", { name: "Edges" })).toBeNull();
  await type("supplies");
  expect(inGroup("Edges")).toEqual([SUPPLIES]);
  expect(screen.queryByRole("group", { name: "Nodes" })).toBeNull();
});

test("edges come by where their label matches, then those found by the type, then those found across the line", async () => {
  // Each target tells which edge it is. In the data the worst is first
  const targets = ["Heart", "Type", "Contains", "Word", "Start", "Start too"];
  open({
    nodes: [node("s", "Valve"), ...targets.map((name) => node(name, name))],
    edges: [
      edge("s", "Heart", "part of"),
      edge("s", "Type", "joins", "t"),
      edge("s", "Contains", "proof he"),
      edge("s", "Word", "one of hers"),
      edge("s", "Start", "of hedges"),
      edge("s", "Start too", "of herbs"),
    ],
    typeLabels: { edge: { t: "kind of helper" } },
  });
  await type("of he");
  expect(options()).toEqual([
    "Valve of hedges Start",
    "Valve of herbs Start too",
    "Valve one of hers Word",
    "Valve proof he Contains",
    "Valve joins Type (kind of helper)",
    "Valve part of Heart",
  ]);
});

test("loops and parallel edges are listed, and an edge without one of its nodes is neither listed nor counted", async () => {
  open({
    edges: [
      edge("li", "li", "feeds"),
      edge("ha", "li", "feeds"),
      edge("ha", "li", "feeds also"),
      edge("ha", "gone", "feeds"),
      edge("gone", "li", "feeds"),
    ],
  });
  await type("feeds");
  expect(options()).toEqual([
    "Liver feeds Liver",
    "Hepatic artery feeds Liver",
    "Hepatic artery feeds also Liver",
  ]);
  expect(said()).toMatch(/\b3\b/);
  expect(said()).not.toMatch(/\b5\b/);
});

test("an edge that is given several times is listed and counted once", async () => {
  const one = edge("ha", "li", "supplies", "s");
  open({ edges: [one, { ...one }, one] });
  await type("supplies");
  expect(options()).toEqual([SUPPLIES]);
  expect(said()).toMatch(/\b1\b/);
  expect(said()).not.toMatch(/\b3\b/);
});

test("edges that read the same have their types beside them, and those of the same type the ids of their nodes", async () => {
  open({
    nodes: [
      node("ha", "Hepatic artery"),
      node("li", "Liver"),
      node("l1", "Lobe"),
      node("l2", "Lobe"),
    ],
    edges: [
      edge("ha", "li", "supplies", "a"),
      edge("ha", "li", "supplies", "v"),
      edge("ha", "l1", "supplies", "a"),
      edge("ha", "l2", "supplies", "a"),
    ],
    typeLabels: { edge: { a: "by day", v: "by night" } },
  });
  await type("supplies");
  expect(options()).toHaveLength(4);
  const [day, night, first, second] = options();
  expect(day).toContain("by day");
  expect(night).toContain("by night");
  expect(first).toMatch(/\bl1\b/);
  expect(second).toMatch(/\bl2\b/);
});

test("a press on an edge hands over the application's own edge, closes the list and leaves the focus in the field", async () => {
  const { onchoose, onchooseedge } = open();
  await type("supplies");
  const [option] = screen.queryAllByRole("option");
  expect(option).toBeDefined();
  await fireEvent.pointerDown(option);
  await fireEvent.pointerUp(option);
  await fireEvent.click(option);
  expect(onchooseedge).toHaveBeenCalledOnce();
  expect(onchooseedge.mock.calls[0][0]).toBe(edges[2]);
  expect(onchoose).not.toHaveBeenCalled();
  expect(options()).toEqual([]);
  expect(document.activeElement).toBe(field());
});

test("the arrows go from the nodes on into the edges and round, and Enter chooses the edge they are on", async () => {
  const { onchoose, onchooseedge } = open();
  await type("art");
  const walked: (string | null)[] = [];
  for (let step = 0; step < 5; step += 1) {
    await press("ArrowDown");
    walked.push(active());
  }
  expect(walked).toEqual([
    "Hepatic artery",
    "Heart",
    MITRAL,
    AORTIC,
    "Hepatic artery",
  ]);
  await press("ArrowUp");
  expect(active()).toBe(AORTIC);
  await press("Enter");
  expect(onchooseedge.mock.calls).toEqual([[edges[1]]]);
  expect(onchoose).not.toHaveBeenCalled();
});

test("Enter takes an edge that is the only match of both kinds", async () => {
  const { onchoose, onchooseedge } = open();
  await type("supplies");
  await press("Enter");
  expect(onchooseedge.mock.calls).toEqual([[edges[2]]]);
  expect(onchoose).not.toHaveBeenCalled();
});

test("with one node and one edge that match, Enter chooses neither", async () => {
  const { onchoose, onchooseedge } = open({
    nodes: [...nodes, node("s", "Supplies room")],
  });
  await type("supplies");
  await press("Enter");
  expect(onchoose).not.toHaveBeenCalled();
  expect(onchooseedge).not.toHaveBeenCalled();
  expect(options()).toEqual(["Supplies room", SUPPLIES]);
});

test("the active edge stays that when the data come in other objects and another order", async () => {
  const { onchooseedge, rerender } = open();
  await type("part of");
  await press("ArrowDown");
  await press("ArrowDown");
  expect(active()).toBe(AORTIC);
  const next = [edge("ha", "h", "part of"), ...edges].map((one) => ({
    ...one,
  }));
  await rerender({
    edges: next.reverse(),
    nodes: nodes.map((n) => ({ ...n })),
  });
  expect(active()).toBe(AORTIC);
  await press("Enter");
  expect(onchooseedge).toHaveBeenCalledOnce();
  expect(onchooseedge.mock.calls[0][0]).toBe(
    next.find(({ source }) => source === "av"),
  );
});

test.each([
  ["another label", { label: "part of it" }],
  ["another type", { type: "other" }],
  ["another end", { target: "li" }],
])(
  "an edge with %s is not taken for the active one: none is active, and Enter chooses none",
  async (_, change) => {
    const { onchooseedge, rerender } = open();
    await type("part of");
    await press("ArrowDown");
    await press("ArrowDown");
    expect(active()).toBe(AORTIC);
    await rerender({ edges: [edges[0], { ...edges[1], ...change }] });
    expect(options()).toHaveLength(2);
    expect(active()).toBeNull();
    await press("Enter");
    expect(onchooseedge).not.toHaveBeenCalled();
  },
);

test('nor is one of the type "1" taken for one of the type 1', async () => {
  const { onchooseedge, rerender } = open();
  // As unchecked data have it
  const typed = (type: unknown) => [
    { ...edges[0], type, label: "borders" } as (typeof edges)[number],
  ];
  await rerender({ edges: typed(1) });
  await type("borders");
  expect(options()).toHaveLength(1);
  await rerender({ edges: typed("1") });
  await press("Enter");
  expect(onchooseedge).not.toHaveBeenCalled();
});

test("a node that goes while the list is open takes its edges with it", async () => {
  const { rerender } = open();
  await type("part of");
  expect(options()).toEqual([MITRAL, AORTIC]);
  await rerender({ nodes: nodes.filter(({ id }) => id !== "mv") });
  expect(options()).toEqual([AORTIC]);
  expect(said()).toMatch(/\b1\b/);
});

const WORDS = {
  count: (shown: number, total: number) => `${shown}/${total} N`,
  countEdges: (shown: number, total: number) => `${shown}/${total} E`,
};

test("both counts are announced, in the one line that was there before", async () => {
  open({ messages: WORDS });
  const status = screen.getByRole("status");
  await type("art");
  expect(said()).toContain("2/2 N");
  expect(said()).toContain("2/2 E");
  expect(screen.getByRole("status")).toBe(status);
});

test("the count of edges has words of its own", async () => {
  open();
  await type("art");
  expect(said()).toMatch(/\b2 nodes\b/);
  expect(said()).toMatch(/\b2\b[^,.;]*\bedges\b/);
});

test("where neither a node nor an edge matches, it says that nothing was found", async () => {
  open();
  await type("spleen");
  expect(said()).toBe("Nothing found");
});

test("the application replaces the headings and the words for edges, each on its own", async () => {
  const messages = {
    nodes: "Knoten",
    edges: "Kanten",
    countEdges: () => "Kanten gefunden",
    labelWithEdges: "Suchen",
    noneWithEdges: "Nichts",
  };
  open({ messages });
  expect(field().labels?.[0].textContent).toBe("Suchen");
  await type("art");
  expect(inGroup("Knoten")).toHaveLength(2);
  expect(inGroup("Kanten")).toHaveLength(2);
  expect(said()).toContain("Kanten gefunden");
  await type("spleen");
  expect(said()).toBe("Nichts");
});

test.each(
  unusable({
    nodes: "Nodes",
    edges: "Edges",
    countEdges: () => "",
    labelWithEdges: "Find a node or an edge",
    noneWithEdges: "Nothing found",
  }),
)("%s leave the search its own words for edges", async (_, messages) => {
  open({ messages });
  expect(field().labels?.[0].textContent).toBe("Find a node or an edge");
  await type("art");
  expect(inGroup("Nodes")).toHaveLength(2);
  expect(inGroup("Edges")).toHaveLength(2);
  expect(said()).toMatch(/\b2\b.*\bedges\b/);
  await type("spleen");
  expect(said()).toBe("Nothing found");
});

const broken = {
  source: "ha",
  target: "li",
  get label(): string {
    throw new Error("unreadable");
  },
};
const noText = {
  toString(): string {
    throw new Error("no text");
  },
};

test("edges that cannot be read are left out, and the others are found", async () => {
  const odd = [null, 7, broken, { ...edges[2], label: noText }, edges[2]];
  open({ edges: odd });
  await type("supplies");
  expect(options()).toEqual([SUPPLIES]);
});

test.each([
  ["edges that are no list", { edges: { error: "failed" } as never }],
  ["no edges yet", { edges: undefined }],
])("with %s, as from a server, the nodes are still found", async (_, more) => {
  const { rerender } = open();
  await rerender(more);
  await type("art");
  expect(options()).toEqual(["Hepatic artery", "Heart"]);
  // And the edges are, once they are there
  await rerender({ edges });
  expect(options()).toEqual(["Hepatic artery", "Heart", MITRAL, AORTIC]);
});

test("words for types that cannot be read leave the edges found by their labels", async () => {
  const typeLabels = {
    get edge(): Record<string, string> {
      throw new Error("unreadable");
    },
  };
  open({ edges: [edge("ha", "li", "supplies", "s")], typeLabels });
  await type("supplies");
  expect(options()).toEqual([SUPPLIES]);
});

test("very long names and relations are cut in the lines, of which there are no more than are shown", async () => {
  const long = (letter: string, length: number) => letter.repeat(length);
  const many = Array.from({ length: 1000 }, (_, i) =>
    node(`n${i}`, long("x", 1_000_000)),
  );
  const { container } = open({
    nodes: many,
    edges: many.map(({ id }) => edge(id, "n0", `rel ${long("y", 16_000)}`)),
  });
  await type("rel");
  // Ten edges and what leads to the rest
  expect(screen.queryAllByRole("option")).toHaveLength(11);
  // Three texts of 1,000 letters at most in each, and ids beside them
  expect(container.textContent.length).toBeLessThan(40_000);
});

test("a letter typed reads each field of the data once at most, and the arrows read none", async () => {
  let reads = 0;
  const counted = <Record extends object>(record: Record): Record =>
    new Proxy(record, {
      get: (of, key) => {
        reads += 1;
        return Reflect.get(of, key);
      },
    });
  open({ nodes: nodes.map(counted), edges: edges.map(counted) });
  field().focus();
  reads = 0;
  await fireEvent.input(field(), { target: { value: "art" } });
  expect(options()).toHaveLength(4);
  // id, label and type of a node; the ends, label and type of an edge
  expect(reads).toBeLessThanOrEqual(3 * nodes.length + 4 * edges.length);
  reads = 0;
  for (const key of ["ArrowDown", "ArrowDown", "ArrowDown", "ArrowUp"])
    await press(key);
  expect(active()).not.toBeNull();
  expect(reads).toBe(0);
});

test("a type is found as it is called: by itself without words for it, and by them alone where there are some", async () => {
  open({
    edges: [edge("mv", "h", undefined, "po"), edge("ha", "li", undefined, "x")],
    typeLabels: { edge: { po: "belongs to" } },
  });
  await type("x");
  expect(options()).toEqual(["Hepatic artery x Liver"]);
  await type("po");
  expect(options()).toEqual([]);
});

test("an edge without a label and a type is found by both its nodes, one after the other", async () => {
  open({ edges: [edge("mv", "h")] });
  await type("valve he");
  expect(options()).toEqual(["Mitral valve Heart"]);
});

test("the field shows the relation of an edge that was chosen", async () => {
  open();
  await type("supplies");
  await fireEvent.click(screen.getByRole("option"));
  expect(field().value).toBe("supplies");
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("of a kind without a match nothing is said, and it has no heading", async () => {
  open();
  await type("supplies");
  expect(said()).toBe("1 edge found");
  expect(screen.queryByRole("group", { name: "Nodes" })).toBeNull();
});

test("the arrow goes by how the list is read, also where the field alone is turned", async () => {
  open();
  const arrowOf = async () => {
    await type("supplies");
    return screen.getByRole("option").querySelector("[aria-hidden]")!
      .textContent;
  };
  field().style.direction = "rtl";
  expect(await arrowOf()).toBe("→");
  field().style.direction = "ltr";
  field().parentElement!.style.direction = "rtl";
  expect(await arrowOf()).toBe("←");
});
