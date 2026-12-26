// One long text that many records share costs no text of its own at each record: in time, against the same graph with
// short texts, and in what is warned. What is written of it is in long-shared.test.ts.
import { render, waitFor } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { long, LONGEST, ring } from "../../test/long-texts.ts";
import type { GraphData } from "./data.ts";
import { toGraph } from "./graph.ts";
import { GraphView, type GraphLayout, type GraphViewProps } from "./index.ts";
import { Positions } from "./layout/positions.ts";
import { resolveStyles } from "./style.ts";

afterEach(() => vi.restoreAllMocks());

// So many records make a text of their own each, where it is done, in a time far over the margin, and fit in memory
const RECORDS = 4_000;
// As many are enough where letters are counted and not time
const FEW = 200;
type Texts = Record<"hub" | "type" | "label", string>;
const SHORT: Texts = { hub: "hub", type: "is_a", label: "part" };

// Fresh strings for each graph, so that none is known from the last
const LONG: Record<keyof Texts, () => Texts> = {
  hub: () => ({ ...SHORT, hub: long("ī", LONGEST) }),
  type: () => ({ ...SHORT, type: long("ţ", LONGEST) }),
  label: () => ({ ...SHORT, label: long("ř", LONGEST) }),
};

/** A tree of two ranks under one node, to which all edges of the first lead, with these texts */
function tree({ hub, type, label }: Texts): GraphData {
  const half = RECORDS / 2;
  const leaf = (i: number) => `n${i}`;
  return {
    nodes: [
      { id: hub, label: "Hub" },
      ...Array.from({ length: RECORDS }, (_, i) => ({
        ...{ id: leaf(i), label: `Node ${i}`, type },
      })),
    ],
    edges: Array.from({ length: RECORDS }, (_, i) => ({
      source: leaf(i),
      target: i < half ? hub : leaf(i - half),
      ...{ type, label },
    })),
  };
}

const timeOf = (act: () => void): number => {
  const from = performance.now();
  act();
  return performance.now() - from;
};

// On a busy machine one time says little: a text made at each record is slow each time
const TRIES = 6;

/**
 * How long it takes with one long text, and how long it may: twice what it takes with short ones, and some. Of several
 * tries the first that is quick enough, or the last. `prepare` answers with what is timed, and is not timed itself
 */
function times(
  field: keyof Texts,
  prepare: (data: GraphData, texts: Texts) => () => void,
): [took: number, most: number] {
  const timed = (texts: Texts) => timeOf(prepare(tree(texts), texts));
  timed(SHORT);
  let [took, most] = [Infinity, 0];
  for (let i = 0; i < TRIES && took >= most; i += 1) {
    most = 2 * timed(SHORT) + 60;
    took = timed(LONG[field]());
  }
  return [took, most];
}

const LAYOUTS: GraphLayout[] = [
  "force",
  "hierarchy",
  "radial",
  "concentric",
  "grid",
];
const options = ({ type }: Texts) => ({ hierarchyTypes: [type] });
const FIELDS = ["hub", "type", "label"] as const;
const each = <Of>(all: readonly Of[]) =>
  all.flatMap((of) => FIELDS.map((field) => [of, field] as const));

test.each(each(LAYOUTS))(
  "the layout %s takes no longer where the %s is one long text",
  (layout, field) => {
    const [took, most] = times(field, (data, texts) => () => {
      new Positions().update(data, layout, options(texts));
    });
    expect(took).toBeLessThan(most);
  },
  60_000,
);

test.each(FIELDS)(
  "what is drawn is made no slower where the %s is one long text",
  (field) => {
    const [took, most] = times(field, (data) => {
      const places = new Map(
        data.nodes.map(({ id }, i) => [id, { x: i, y: i }]),
      );
      return () => void toGraph(data, resolveStyles(data, {}), places);
    });
    expect(took).toBeLessThan(most);
  },
  60_000,
);

const anew = ({ nodes, edges }: GraphData): GraphData => ({
  nodes: nodes.map((node) => ({ ...node })).reverse(),
  edges: edges.map((edge) => ({ ...edge })).reverse(),
});

test.each(each<GraphLayout>(["force", "hierarchy"]))(
  "the same data in new objects are taken up no slower in %s where the %s is one long text",
  (layout, field) => {
    const [took, most] = times(field, (data, texts) => {
      const positions = new Positions();
      positions.update(data, layout, options(texts));
      const again = anew(data);
      return () => void positions.update(again, layout, options(texts));
    });
    expect(took).toBeLessThan(most);
  },
  60_000,
);

const MANY = Array.from({ length: FEW }, (_, i) => i);

// Of each, so many issues whose words would hold the long text
const ISSUES: [string, () => Partial<GraphViewProps> & GraphData][] = [
  [
    "edges to a node that is not there",
    () => {
      const source = long("i");
      return {
        nodes: [{ id: "a", label: "Heart" }],
        edges: MANY.map(() => ({ source, target: "a" })),
      };
    },
  ],
  [
    "nodes with one id",
    () => {
      const id = long("i", LONGEST);
      return { nodes: MANY.map(() => ({ id, label: "Heart" })), edges: [] };
    },
  ],
  [
    "styles that answer one text for a colour",
    () => {
      const color = long("c");
      return { ...ring(FEW), nodeStyle: () => ({ color }) };
    },
  ],
];

test.each(ISSUES)(
  "what is warned of %s, where nobody listens, is small",
  async (_, props) => {
    let written = 0;
    const warn = vi
      .spyOn(console, "warn")
      .mockImplementation((words: string) => void (written += words.length));
    render(GraphView, { ...props(), label: "Anatomy" });
    await waitFor(() =>
      expect(warn.mock.calls.length).toBeGreaterThanOrEqual(1),
    );
    expect(written).toBeLessThan(100_000);
  },
  60_000,
);
