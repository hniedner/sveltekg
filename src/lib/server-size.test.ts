// @vitest-environment node
// How much a server writes and works for what somebody sends: a small request must not cost it a large page.
import { render } from "svelte/server";
import { expect, test } from "vitest";
import type { GraphLegendProps, GraphViewProps } from "./index.ts";

const { GraphView, GraphLegend } = await import("./index.ts");

const LONG = 100_000;
const many = <Item>(length: number, item: (index: number) => Item) =>
  Array.from({ length }, (_, index) => item(index));
const bodyOf = (props: Partial<GraphViewProps>) =>
  render(GraphView, {
    props: { nodes: [], edges: [], label: "Anatomy", ...props },
  }).body;

const TWO = [
  { id: "a", label: "Heart", type: "u" },
  { id: "b", label: "Aorta", type: "u" },
];
// Each writes one long text of the request at every node or edge
test.each<[string, Partial<GraphViewProps>]>([
  [
    "the words for a type of nodes",
    {
      nodes: [
        ...TWO,
        ...many(4_000, (i) => ({ id: `${i}`, label: "", type: "t" })),
      ],
      typeLabels: { node: { t: "x".repeat(LONG) } },
    },
  ],
  [
    "the words for a type of edges",
    {
      nodes: many(1_000, (i) => ({ id: `${i}`, label: `${i}` })),
      edges: many(4_000, (i) => ({
        source: `${i % 1_000}`,
        target: `${(i * 7 + 1) % 1_000}`,
        type: "t",
      })),
      typeLabels: { edge: { t: "x".repeat(LONG) } },
    },
  ],
  [
    "a function of the application's words",
    {
      nodes: many(4_000, (i) => ({ id: `${i}`, label: "" })),
      messages: { node: () => "x".repeat(LONG) },
    },
  ],
  [
    "the words for what is selected",
    {
      nodes: many(4_000, (i) => ({ id: `${i}`, label: `${i}` })),
      selected: many(4_000, (i) => `${i}`),
      messages: { selected: () => "x".repeat(LONG) },
    },
  ],
])("%s, however long, make no very large page of a server", (_, props) => {
  expect(bodyOf(props).length).toBeLessThan(1_500_000);
});

test("what the page writes counts to the letter: 500,000 of them are there, and one more leaves the list out", () => {
  const listed = (letters: number) =>
    bodyOf({
      nodes: many(Math.ceil(letters / 1_000), (i) => ({
        id: `${i}`,
        label: "x".repeat(Math.min(1_000, letters - 1_000 * i)),
      })),
    }).includes("xx");
  expect(listed(500_000)).toBe(true);
  expect(listed(500_001)).toBe(false);
});

test.each<[string, unknown]>([
  ["spaces before a letter", `${" ".repeat(500_000)}x`],
  ["a list", Array.from({ length: 100_000 }, () => 1)],
])(
  "words for a type that are %s are not read through at each edge",
  (_, word) => {
    const props = (of: unknown): Partial<GraphViewProps> => ({
      nodes: many(100, (i) => ({ id: `${i}`, label: `${i}` })),
      edges: many(4_900, (i) => ({
        source: `${i % 100}`,
        target: `${(i * 7 + 1) % 100}`,
        type: "t",
      })),
      typeLabels: { edge: { t: of as string } },
    });
    const time = (of: unknown) => {
      const from = performance.now();
      bodyOf(props(of));
      return performance.now() - from;
    };
    time("part of");
    expect(time(word)).toBeLessThan(5 * time("part of") + 500);
  },
);

test("a legend of 40,000 types is written in a time that grows with their number, and not with its square", () => {
  const time = (count: number) => {
    const props: GraphLegendProps = {
      nodeTypes: many(count, (i) => `type ${i}`),
      edgeTypes: many(count, (i) => `type ${i}`),
    };
    const from = performance.now();
    const { body } = render(GraphLegend, { props });
    expect(body).toContain(`type ${count - 1}`);
    return performance.now() - from;
  };
  time(5_000);
  // Eight times as many: by the square it was 64 times as long
  expect(time(40_000)).toBeLessThan(30 * Math.max(time(5_000), 5));
});
