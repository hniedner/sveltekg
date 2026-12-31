// At which end, or how far along, the strokes of a line that does not hold are chosen to stand. That they are on that line
// and on no other one: struck.test.ts
import { beforeAll, expect, test } from "vitest";
import { graph } from "../../test/graphs.ts";
import { Keys, toGraph } from "./graph.ts";
import { runsOf } from "./layout/drawn.ts";
import { arrange } from "./layout/layout.ts";
import { fetched } from "./layout/loaded.ts";
import type { Places } from "./layout/place.ts";
import { resolveStyles } from "./style.ts";
import type { GraphEdge } from "./types.ts";

beforeAll(() => fetched("hierarchy"));

const graphStyle = { edgeTypes: { no: { mark: "struck" as const } } };

// Where the strokes of the edges from the first to the second node of `excluded` are
function chosen(
  ids: string,
  edges: string,
  excluded: string,
  run: "straight" | "curved" | "round" | "hierarchy" = "straight",
  places?: Places,
) {
  const data = graph(ids, edges);
  const pair = ({ source, target }: GraphEdge) => `${source}>${target}`;
  // Of several between the same two nodes, the last
  const marked = (edge: GraphEdge, i: number) =>
    excluded.split(" ").includes(pair(edge)) &&
    data.edges.findLastIndex((other) => pair(other) === pair(edge)) === i;
  const typed = {
    ...data,
    edges: data.edges.map((edge, i) => ({
      ...edge,
      type: marked(edge, i) ? "no" : "has",
    })),
  };
  const laid = run === "hierarchy" ? arrange(typed, run, {}) : undefined;
  const line = { curved: { bend: 0.5 }, round: { round: 0.5 } };
  const runOf =
    run === "curved" || run === "round"
      ? () => ({ line: line[run] })
      : runsOf(typed, laid ?? {});
  const at = typed.nodes.map(({ id }, i) => {
    const around = (2 * Math.PI * i) / typed.nodes.length;
    const place = { x: 300 * Math.cos(around), y: 300 * Math.sin(around) };
    return [id, place] as const;
  });
  const shown = toGraph(
    typed,
    resolveStyles(typed, { graphStyle }),
    places ?? laid?.places ?? new Map(at),
    new Keys(),
    { runOf, sight: { ground: "light", share: 1 } },
  );
  return shown
    .filterEdges((_, { edge }) => edge.type === "no")
    .map((key) => shown.getEdgeAttribute(key, "struckAt"));
}

test.each([
  ["the only one at its target", "m p q", "m>p m>q", "target"],
  ["the only one at its source only", "a b c", "a>b c>b", "source"],
  ["beside its like between the same two nodes", "a b", "a>b a>b", "target"],
])(
  "the strokes of a line that is %s stand at that end",
  (_, ids, edges, end) => {
    expect(new Set(chosen(ids, edges, edges.split(" ")[0]))).toEqual(
      new Set([end]),
    );
  },
);

test.each(["curved", "straight"] as const)(
  "of two %s lines between the same two nodes, each comes to its node by itself",
  (run) => {
    expect(chosen("a b", "a>b a>b", "a>b", run)).toContain("target");
  },
);

test("lines that go round come to their nodes together, so neither end is one of their own", () => {
  const [at] = chosen("a b c", "a>b a>b", "a>b", "round");
  expect(at).toEqual(expect.any(Number));
});

test("along the ranks a line that alone leaves its source upwards has its strokes there", () => {
  const edges = "m>p x>p y>p c>m d>m e>m f>m";
  const at = chosen("m p x y c d e f", edges, "m>p", "hierarchy");
  expect(at).toEqual(["source"]);
});

test("in a graph so crowded that no look for a free place pays, the strokes stand half way", () => {
  const sides = Array.from({ length: 18 }, (_, i) => i);
  const ids = sides.flatMap((i) => [`a${i}`, `b${i}`]).join(" ");
  const edges = sides.flatMap((i) => sides.map((j) => `a${i}>b${j}`)).join(" ");
  const all = chosen(ids, edges, edges);
  expect(all).toHaveLength(324);
  expect(new Set(all)).toEqual(new Set([0.5]));
});
