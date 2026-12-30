// The legend's lists of the rules by column: what a reader of the page meets. The server's render is in
// legend-rules-server.test.ts.
import { render, screen, within } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { DARK, grounded, hex, LIGHT } from "../../test/pair-stage.ts";
import { styleWith } from "../../test/rules-stage.ts";
import { boxOf, ringsOf } from "../../test/svg-path.ts";
import { GraphLegend, type GraphLegendProps } from "./index.ts";

afterEach(() => void vi.restoreAllMocks());

const legendOf = (look: object, props: GraphLegendProps = {}) =>
  render(GraphLegend, { graphStyle: styleWith(look), ...props });

const nameOf = (list: HTMLElement) =>
  document.getElementById(list.getAttribute("aria-labelledby") ?? "")
    ?.textContent;
const itemsIn = (list: HTMLElement) => within(list).queryAllByRole("listitem");
// Each list as its name and the texts of its entries, in the page's order
const shown = () =>
  screen
    .queryAllByRole("list")
    .map((list) => [
      nameOf(list),
      ...itemsIn(list).map((item) => item.textContent.trim()),
    ]);
const listNames = () => shown().map(([name]) => name);

type Paths = Record<string, string>[];
const pathsOf = (svg: Element): Paths =>
  [...svg.querySelectorAll("path")].map((path) =>
    Object.fromEntries([...path.attributes].map((it) => [it.name, it.value])),
  );
// The samples of each entry of the list of this name, each as its paths
function samplesOf(name: string): Paths[][] {
  expect(listNames()).toContain(name);
  return itemsIn(screen.getByRole("list", { name })).map((item) =>
    [...item.querySelectorAll('svg[aria-hidden="true"]')].map(pathsOf),
  );
}
// Fill and border of a node, line and head of an edge
const paintsOf = (sample: Paths) =>
  sample.map(({ fill, stroke }) => hex(stroke ?? fill));
const coloursOf = (name: string) =>
  samplesOf(name).map((entry) => entry.map(paintsOf));
const widthOf = ([fill]: Paths) => {
  const { left, right } = boxOf(ringsOf(fill.d)[0]);
  return right - left;
};

// Any answer, also one that the types do not allow
const scaleSays = (scale: unknown) =>
  ({ scale }) as NonNullable<GraphLegendProps["messages"]>;

const byStatus = { by: "status", values: { draft: {}, final: {} } };
const byRank = {
  by: "rank",
  domain: [0, 500],
  range: { color: ["#ff0000", "#0000ff"] },
};

test("after the types each rule is a list of its own, of nodes and then of edges, in the rules' order", () => {
  legendOf({
    nodeTypes: { organ: {} },
    edgeTypes: { part_of: {} },
    edgeRules: [{ by: "evidence", label: "Evidence", values: { weak: {} } }],
    nodeRules: [{ ...byStatus, label: "Status of the record" }, byRank],
  });
  expect(shown()).toEqual([
    ["Nodes", "organ"],
    ["Edges", "part_of"],
    ["Status of the record", "draft", "final"],
    ["rank", "from 0 to 500"],
    ["Evidence", "weak"],
  ]);
  expect(
    screen.getByRole("list", { name: "Status of the record" }),
  ).toBeTruthy();
});

test("rules need no types to be listed", () => {
  legendOf({ nodeRules: [byStatus] });
  expect(shown()).toEqual([["status", "draft", "final"]]);
});

test.each([
  ["empty", ""],
  ["blank", " \n"],
  ["of letters that are not seen", "\u200b"],
  ["a number", 5],
  ["an object", {}],
  ["a list", ["Status"]],
])("a rule whose label is %s goes by its column's name", (_, label) => {
  legendOf({ nodeRules: [{ ...byStatus, label }] });
  expect(shown()).toEqual([["status", "draft", "final"]]);
});

test("a rule whose label throws goes by its column's name", () => {
  const rule = Object.defineProperty({ ...byStatus }, "label", {
    get() {
      throw new Error("gone");
    },
  });
  legendOf({ nodeRules: [rule] });
  expect(shown()).toEqual([["status", "draft", "final"]]);
});

test("a rule by values has an entry for each, in the order of the names of an object", () => {
  // Parsed, so that __proto__ is an entry of the object's own
  const values = JSON.parse(
    '{"b":{},"10":{},"a":{},"2":{},"__proto__":{},"constructor":{}}',
  ) as object;
  legendOf({ nodeRules: [{ by: "status", values }] });
  expect(shown()).toEqual([
    ["status", "2", "10", "b", "a", "__proto__", "constructor"],
  ]);
});

const BASES = {
  node: {
    shape: "square",
    color: "#111111",
    borderColor: "#222222",
    borderWidth: 2,
  },
  edge: { color: "#111111", width: 3, line: "dashed" },
};
const OVER = {
  node: { x: { color: "#333333" }, y: { shape: "diamond", borderWidth: 0 } },
  edge: { x: { color: "#333333" }, y: { width: 6, line: "dotted" } },
};

test.each(["node", "edge"] as const)(
  "the sample of a %s's value is the look for all with the value's style over it, and no type's",
  (of) => {
    // What the legend draws for a type that has this look of its own
    const wanted = legendOf({
      [`${of}Types`]: {
        x: { ...BASES[of], ...OVER[of].x },
        y: { ...BASES[of], ...OVER[of].y },
      },
    });
    const looks = [...wanted.container.querySelectorAll("svg")].map((svg) => [
      pathsOf(svg),
    ]);
    wanted.unmount();
    legendOf({
      [of]: BASES[of],
      // A type of the name of a value has nothing to do with it
      [`${of}Types`]: { x: { color: "#999999", width: 9, shape: "triangle" } },
      [`${of}Rules`]: [{ by: "status", values: OVER[of] }],
    });
    expect(samplesOf("status")).toEqual(looks);
  },
);

test.each([
  [[0, 500], "from 0 to 500"],
  [[500, 0], "from 500 to 0"],
  [[-2.5, 1e21], "from -2.5 to 1e+21"],
  [[1e-7, 1000000], "from 1e-7 to 1000000"],
])(
  "a scale over %j is one entry with two samples, which says %s",
  (domain, text) => {
    legendOf({ nodeRules: [{ ...byRank, domain }] });
    expect(shown()).toEqual([["rank", text]]);
    // The first is of the first end of the domain, also where that is the larger number
    expect(coloursOf("rank")).toEqual([[["#ff0000"], ["#0000ff"]]]);
  },
);

test("the application replaces the text of a scale", () => {
  legendOf(
    { nodeRules: [byRank] },
    {
      messages: { scale: (from, to) => `${from} – ${to}` },
    },
  );
  expect(shown()).toEqual([["rank", "0 – 500"]]);
});

test.each([
  ["a text", "A text"],
  ["a function that answers blank", () => " "],
  ["a function that answers a number", () => 5],
])("%s for the text of a scale leaves the legend its own", (_, scale) => {
  legendOf({ nodeRules: [byRank] }, { messages: scaleSays(scale) });
  expect(shown()).toEqual([["rank", "from 0 to 500"]]);
});

// How wide each sample's circle is, of the 20 that fill the box
test.each([
  [
    [6, 20],
    [6, 20],
  ],
  [
    [20, 6],
    [20, 6],
  ],
  [
    [50, 100],
    [10, 20],
  ],
  [
    [8, 8],
    [20, 20],
  ],
  // In proportion it would not be seen
  [
    [1, 100],
    [4, 20],
  ],
  [
    [200, 0.01],
    [20, 4],
  ],
])("the samples of a scale of size %j are %j wide", (size, widths) => {
  legendOf({
    nodeRules: [{ by: "rank", domain: [0, 1], range: { size } }],
  });
  const [[...samples]] = samplesOf("rank");
  expect(samples.map(widthOf)).toEqual(
    widths.map((width) => expect.closeTo(width, 5) as number),
  );
});

test("the smaller sample of a scale of size has the border of its node, drawn as small as the whole", () => {
  legendOf({
    node: { borderColor: "#222222", borderWidth: 4 },
    nodeRules: [{ by: "rank", domain: [0, 1], range: { size: [20, 40] } }],
  });
  // 4 px of the node, where 40 px of radius are 10 in the sample
  const thick = samplesOf("rank")[0].map(([, border]) => {
    const [outer, inner] = ringsOf(border.d).map(boxOf);
    return inner.left - outer.left;
  });
  expect(thick).toEqual([expect.closeTo(1, 5), expect.closeTo(1, 5)]);
});

test.each([
  [
    [2, 8],
    [2, 8],
  ],
  [
    [8, 2],
    [8, 2],
  ],
  // As wide and as thin as a sample of an edge can be
  [
    [0, 40],
    [1, 12],
  ],
])(
  "the samples of a scale of width %j have lines of %j px",
  (width, wanted) => {
    legendOf({
      edgeRules: [{ by: "weight", domain: [0, 1], range: { width } }],
    });
    const [[...samples]] = samplesOf("weight");
    expect(samples.map(([line]) => Number(line["stroke-width"]))).toEqual(
      wanted,
    );
  },
);

test("the samples of a scale have the look for all in what the scale does not say", () => {
  const range = { color: ["#ff0000", "#0000ff"] };
  legendOf({
    node: { shape: "diamond" },
    edge: { line: "dotted" },
    nodeRules: [{ by: "rank", domain: [0, 1], range }],
    edgeRules: [{ by: "weight", domain: [0, 1], range }],
  });
  for (const [fill] of samplesOf("rank")[0])
    expect(ringsOf(fill.d)[0]).toHaveLength(4);
  expect(
    samplesOf("weight")[0].map(([line]) => Boolean(line["stroke-dasharray"])),
  ).toEqual([true, true]);
  expect(coloursOf("weight")).toEqual([
    [
      ["#ff0000", "#ff0000"],
      ["#0000ff", "#0000ff"],
    ],
  ]);
});

test("the samples of a rule by values differ in size as its nodes do, and fill the box where it says no size", () => {
  legendOf({
    node: { size: 10 },
    nodeRules: [
      {
        by: "status",
        values: { small: { size: 5 }, big: { size: 20 }, usual: {} },
      },
      { by: "rank", values: { one: {}, two: { color: "#111111" } } },
    ],
  });
  const wide = (name: string) => samplesOf(name).map(([one]) => widthOf(one));
  const near = (all: number[]) =>
    all.map((width) => expect.closeTo(width, 5) as number);
  expect(wide("status")).toEqual(near([5, 20, 10]));
  expect(wide("rank")).toEqual(near([20, 20]));
});

test("a value that is an empty text is named, by a word that the application replaces", () => {
  const look = { nodeRules: [{ by: "status", values: { "": {}, a: {} } }] };
  const { unmount } = legendOf(look);
  expect(shown()).toEqual([["status", "(empty)", "a"]]);
  unmount();
  legendOf(look, {
    messages: { blank: "none" },
  });
  expect(shown()).toEqual([["status", "none", "a"]]);
});

test("the entry of what has no type is named too", () => {
  const { unmount } = legendOf(
    { nodeTypes: { "": {}, organ: {} } },
    { ontoggle: vi.fn() },
  );
  expect(shown()).toEqual([["Nodes", "(empty)", "organ"]]);
  expect(screen.getByRole("button", { name: "(empty)" })).toBeTruthy();
  unmount();
  legendOf(
    { nodeTypes: { "": {} } },
    { typeLabels: { node: { "": "Others" } } },
  );
  expect(shown()).toEqual([["Nodes", "Others"]]);
});

const pair = (light: string, dark: string) => ({ light, dark });
// Pairs in the rules only, so that the rules alone have the legend follow the ground
const PAIRED = {
  nodeTypes: { organ: { color: "#111111" } },
  nodeRules: [
    {
      ...byRank,
      range: { color: [pair("#1d4ed8", "#93c5fd"), "#00ff00"] },
    },
  ],
  edgeRules: [
    {
      by: "status",
      values: { draft: { color: pair("#7c2d12", "#fdba74") } },
    },
  ],
};

test.each([
  ["light", LIGHT, "#1d4ed8", "#7c2d12"],
  ["dark", DARK, "#93c5fd", "#fdba74"],
])(
  "on a %s ground the samples of rules have that side of each pair",
  async (_, ground, node, edge) => {
    grounded(ground);
    legendOf(PAIRED);
    await tick();
    expect(coloursOf("rank")).toEqual([[[node], ["#00ff00"]]]);
    expect(coloursOf("status")).toEqual([[[edge, edge]]]);
  },
);

test("the samples of rules change with the ground", async () => {
  const turn = grounded(LIGHT);
  legendOf(PAIRED);
  await tick();
  turn(DARK);
  flushSync();
  await tick();
  expect(coloursOf("status")).toEqual([[["#fdba74", "#fdba74"]]]);
});

test("the samples of types show what the type gives, also where a rule goes over it", () => {
  const types = {
    nodeTypes: { organ: { color: "#111111", size: 12 } },
    edgeTypes: { part_of: { color: "#222222" } },
  };
  const rule = (value: string) => ({
    by: "type",
    values: { [value]: { color: "#ff0000", width: 9, shape: "square" } },
  });
  const ofTypes = (look: object) => {
    const { unmount } = legendOf(look);
    const drawn = [samplesOf("Nodes"), samplesOf("Edges")];
    unmount();
    return drawn;
  };
  const plain = ofTypes(types);
  expect(
    ofTypes({
      ...types,
      nodeRules: [rule("organ"), { ...byRank, by: "type" }],
      edgeRules: [rule("part_of")],
    }),
  ).toEqual(plain);
});

test("with ontoggle the entries of types are buttons, and those of rules are not", () => {
  legendOf(
    { nodeTypes: { organ: {} }, nodeRules: [byStatus, byRank] },
    { ontoggle: vi.fn() },
  );
  expect(shown()).toEqual([
    ["Nodes", "organ"],
    ["status", "draft", "final"],
    ["rank", "from 0 to 500"],
  ]);
  expect(
    screen.getAllByRole("button").map((it) => it.textContent.trim()),
  ).toEqual(["organ"]);
});

const gone = () => {
  throw new Error("gone");
};
const throwing = (rule: object, field: string | number) =>
  Object.defineProperty(rule, field, { enumerable: true, get: gone });
const range = { color: ["#111111", "#222222"] };
// As GraphView tells them (rules-told.test.ts), but for a column that no record has: the legend has no records
const FAULTS: [string, unknown][] = [
  ["a number", 5],
  ["a text", "status"],
  ["null", null],
  ["a list", []],
  ["a column only", { by: "x" }],
  ["values and a domain", { by: "x", values: {}, domain: [0, 1] }],
  ["no column", { values: { a: {} } }],
  ["a number for a column", { by: 5, values: { a: {} } }],
  ["an empty column", { by: "", values: { a: {} } }],
  ["a column that throws", throwing({ values: { a: {} } }, "by")],
  ["a number for values", { by: "x", values: 5 }],
  ["a list for values", { by: "x", values: [{}] }],
  ["values that throw", throwing({ by: "x" }, "values")],
  ["no domain", { by: "x", range }],
  ["a domain of one", { by: "x", domain: [0], range }],
  ["a domain of three", { by: "x", domain: [0, 1, 2], range }],
  ["an endless domain", { by: "x", domain: [0, Infinity], range }],
  ["a text in a domain", { by: "x", domain: [0, "1"], range }],
  ["a domain too wide", { by: "x", domain: [-1.7e308, 1.7e308], range }],
  ["a domain that throws", throwing({ by: "x", range }, "domain")],
  ["no range", { by: "x", domain: [0, 1] }],
  ["a number for a range", { by: "x", domain: [0, 1], range: 5 }],
  ["an empty range", { by: "x", domain: [0, 1], range: {} }],
  ["a range that throws", throwing({ by: "x", domain: [0, 1] }, "range")],
];

const spoken = () =>
  (["error", "warn", "info", "log", "debug"] as const).map((kind) =>
    vi.spyOn(console, kind),
  );
const calls = (spies: ReturnType<typeof spoken>) =>
  spies.flatMap(({ mock }) => mock.calls);

test.each(FAULTS)(
  "a rule that is %s is not in the legend, without a word, and the rules around it are",
  (_, faulty) => {
    const said = spoken();
    legendOf({
      nodeRules: [byStatus, faulty, { ...byRank, label: "After" }],
    });
    expect(shown()).toEqual([
      ["status", "draft", "final"],
      ["After", "from 0 to 500"],
    ]);
    expect(calls(said)).toEqual([]);
  },
);

test("the same holds for rules of edges, and for one that cannot be read from its list", () => {
  const said = spoken();
  const faulty = FAULTS.map(([, rule]) => rule);
  legendOf({
    edgeRules: throwing([...faulty, {}, byStatus], faulty.length),
  });
  expect(shown()).toEqual([["status", "draft", "final"]]);
  expect(calls(said)).toEqual([]);
});

test.each([
  ["a text", { nodeRules: "status" }],
  ["an object", { nodeRules: byStatus }],
  [
    "a list that throws when counted",
    { nodeRules: new Proxy([], { get: gone }) },
  ],
  ["a field that throws", throwing({}, "nodeRules")],
])(
  "rules of nodes in %s are none, and those of edges are listed",
  (_, look) => {
    const said = spoken();
    const graphStyle = Object.defineProperties(
      { edgeRules: [byStatus] },
      Object.getOwnPropertyDescriptors(look),
    );
    legendOf(graphStyle);
    expect(shown()).toEqual([["status", "draft", "final"]]);
    expect(calls(said)).toEqual([]);
  },
);

test("a value whose style cannot be used stays, and looks as without it", () => {
  const said = spoken();
  const values = throwing(
    {
      colour: { color: "red" },
      "no style": "#222222",
      list: ["#222222"],
      nothing: null,
      field: throwing({}, "color"),
      good: { color: "#333333" },
    },
    "unread",
  );
  legendOf({
    node: { color: "#111111" },
    nodeRules: [{ by: "status", values }],
  });
  const texts = [
    "colour",
    "no style",
    "list",
    "nothing",
    "field",
    "good",
    "unread",
  ];
  expect(shown()).toEqual([["status", ...texts]]);
  expect(coloursOf("status")).toEqual(
    texts.map((text) => [[text === "good" ? "#333333" : "#111111"]]),
  );
  expect(calls(said)).toEqual([]);
});

test("a scale of which no field can be used and a rule without values are not in the legend", () => {
  legendOf({
    nodeRules: [
      { by: "rank", domain: [0, 1], range: { color: ["red", "blue"] } },
      { by: "kind", values: {} },
      byStatus,
    ],
  });
  expect(shown()).toEqual([["status", "draft", "final"]]);
});

test("a scale of which one field cannot be used shows the others", () => {
  const said = spoken();
  legendOf({
    node: { color: "#111111" },
    nodeRules: [
      {
        by: "rank",
        domain: [0, 1],
        range: { color: ["red", "#222222"], size: [6, 20] },
      },
    ],
  });
  expect(coloursOf("rank")).toEqual([[["#111111"], ["#111111"]]]);
  expect(samplesOf("rank")[0].map(widthOf)).toEqual([
    expect.closeTo(6, 5),
    expect.closeTo(20, 5),
  ]);
  expect(calls(said)).toEqual([]);
});

// Every id that names a list is there once on the page
const idsOfLists = () =>
  screen.getAllByRole("list").map((list) => {
    const id = list.getAttribute("aria-labelledby") ?? "";
    expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
    return id;
  });

test("lists of one name are each named by their own heading, also in two legends on a page", () => {
  const look = {
    nodeRules: [byStatus, { by: "status", values: { other: {} } }],
    edgeRules: [byStatus],
  };
  legendOf(look);
  legendOf(look);
  expect(screen.queryAllByRole("list", { name: "status" })).toHaveLength(6);
  expect(new Set(idsOfLists()).size).toBe(6);
});

test("another graphStyle has other lists", async () => {
  const { rerender } = legendOf({
    nodeRules: [byStatus],
    edgeRules: [byStatus],
  });
  expect(shown()).toEqual([
    ["status", "draft", "final"],
    ["status", "draft", "final"],
  ]);
  await rerender({
    graphStyle: styleWith({
      nodeRules: [{ by: "status", values: { old: {} } }, byRank],
    }),
  });
  expect(shown()).toEqual([
    ["status", "old"],
    ["rank", "from 0 to 500"],
  ]);
  await rerender({
    graphStyle: styleWith({
      node: { color: "#123456" },
      nodeRules: [byStatus],
    }),
  });
  expect(coloursOf("status")).toEqual([[["#123456"]], [["#123456"]]]);
  await rerender({ graphStyle: styleWith({ nodeTypes: { organ: {} } }) });
  expect(shown()).toEqual([["Nodes", "organ"]]);
});

// Without the marks that Svelte leaves in the page, and with the legend's own number in its ids taken out
function markup(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  const marks = document.createTreeWalker(copy, NodeFilter.SHOW_COMMENT);
  const all: Node[] = [];
  while (marks.nextNode()) all.push(marks.currentNode);
  for (const mark of all) (mark as Comment).remove();
  return copy.innerHTML.replace(
    /(id|aria-labelledby)="[^"]*-(node|edge)"/g,
    '$1="*-$2"',
  );
}

// What it is without rules
test.each([
  ["no rules", {}],
  ["empty lists of rules", { nodeRules: [], edgeRules: [] }],
  ["rules of which none can be used", { nodeRules: [null], edgeRules: 5 }],
])("with %s the legend's markup is as it was", (_, rules) => {
  const { container } = legendOf({
    nodeTypes: { organ: { color: "#111111" } },
    edgeTypes: { part_of: { color: "#222222" } },
    ...rules,
  });
  expect(markup(container)).toMatchInlineSnapshot(
    `"<div class="skg-legend" role="group" aria-label="Legend"><div class="skg-legend-part"><span id="*-node">Nodes</span> <ul class="skg-legend-list" role="list" aria-labelledby="*-node"><li><span class="skg-entry"><svg class="skg-sample" width="24" height="24" viewBox="-12 -12 24 24" aria-hidden="true"><path d="M-10 0A10 10 0 0 1 10 0A10 10 0 0 1 -10 0Z" fill="#111111"></path></svg>organ</span></li></ul></div><div class="skg-legend-part"><span id="*-edge">Edges</span> <ul class="skg-legend-list" role="list" aria-labelledby="*-edge"><li><span class="skg-entry"><svg class="skg-sample" width="40" height="24" viewBox="0 -12 40 24" aria-hidden="true"><path d="M2 0H27" stroke="#222222" stroke-width="2"></path><path d="M27 -4L38 0L27 4Z" fill="#222222"></path></svg>part_of</span></li></ul></div> </div>"`,
  );
});
