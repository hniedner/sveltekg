// Which line an edge has: that of its two ends, wherever it comes in the data and however often.
import { expect, test } from "vitest";
import { scattered, SHAPES } from "../../../test/made-up.ts";
import type { GraphData } from "../data.ts";
import { NO_WISH, present } from "../present.ts";
import { resolveStyles } from "../style.ts";
import type { LayoutFunction } from "../types.ts";
import type { LayoutName } from "./layout.ts";
import { Positions } from "./positions.ts";

function finish(positions: Positions): void {
  while (positions.run) {
    positions.run.step();
    positions.follow();
  }
}

const endsOf = (edge: GraphData["edges"][number]) =>
  `${edge.source} ${edge.target}`;

// By its ends the line of each edge, for edges in the order of `data`
const linesOf = ({ runOf }: Pick<Positions, "runOf">, { edges }: GraphData) =>
  Object.fromEntries(
    edges.map((edge) => [endsOf(edge), runOf(edge)] as const).sort(),
  );

const backwards = ({ nodes, edges }: GraphData): GraphData => ({
  nodes: [...nodes].reverse(),
  edges: [...edges].reverse().map((edge) => ({ ...edge })),
});

test.each([
  ["hierarchy", SHAPES.twoParents(60)],
  ["radial", SHAPES.twoParents(60)],
  ["radial", SHAPES.twoParents(120)],
  ["force", SHAPES.dense(90)],
] as const)(
  "%s: the same graph with its edges in another order keeps the line of each",
  (name, data) => {
    const positions = new Positions();
    positions.update(data, name, {});
    finish(positions);
    const lines = linesOf(positions, data);
    const kinds = new Set(
      Object.values(lines).map((run) => JSON.stringify(run)),
    );
    expect(kinds.size).toBeGreaterThan(3);
    const other = backwards(data);
    positions.update(other, name, {});
    expect(positions.run).toBeUndefined();
    expect(linesOf(positions, other)).toEqual(lines);
  },
);

test("the drawing is told of the same lines when the edges come in another order", () => {
  const data = SHAPES.twoParents(60);
  const positions = new Positions();
  const told: Record<string, unknown>[] = [];
  const nothing = () => undefined;
  const drawing: Parameters<typeof present>[0] = {
    show: (of, _styles, _places, _movement, runOf) => {
      told.push(linesOf({ runOf }, of));
    },
    ...{ restyle: nothing, fit: nothing, jumpTo: nothing, glideTo: nothing },
    ...{ fitTo: nothing, zoom: nothing, stay: nothing, place: nothing },
  };
  const draw = (of: GraphData) =>
    present(
      drawing,
      positions,
      undefined,
      {
        ...{ data: of, visible: of, layout: "hierarchy", layoutOptions: {} },
        styles: resolveStyles(of, {}),
      },
      { ...NO_WISH, still: true },
    );
  draw(data);
  draw(backwards(data));
  expect(told).toHaveLength(2);
  expect(told[1]).toEqual(told[0]);
});

test("force: while a graph that has grown settles, the earlier edges keep their lines", () => {
  const data = SHAPES.dense(90);
  const positions = new Positions();
  positions.update(data, "force", {});
  finish(positions);
  const lines = linesOf(positions, data);
  const more: GraphData = {
    nodes: [{ id: "new", label: "new" }, ...data.nodes],
    edges: [{ source: "new", target: "n0", type: "near" }, ...data.edges],
  };
  positions.update(more, "force", {});
  expect(positions.run).toBeDefined();
  expect(linesOf(positions, data)).toEqual(lines);
});

test("where the application's own layout answers after it had failed, no edge has the line of the layout that stood in", () => {
  const data = SHAPES.dense(40);
  let isBroken = true;
  const own: LayoutFunction = ({ nodes }) => {
    if (isBroken) throw new Error("not yet");
    return new Map(nodes.map(({ id }, i) => [id, { x: i, y: i % 7 }]));
  };
  const positions = new Positions();
  positions.update(data, own, {});
  finish(positions);
  expect(positions.drawn).toBeDefined();
  isBroken = false;
  const more = {
    ...data,
    nodes: [...data.nodes, { id: "new", label: "new" }],
  };
  positions.update(more, own, {});
  for (const run of Object.values(linesOf(positions, more)))
    expect(run.line).toBeUndefined();
});

test.each(["force", "radial", "hierarchy"] as const satisfies LayoutName[])(
  "%s: an edge that is in the data twice has the line that it has when it is there once",
  (name) => {
    for (const seed of [1, 2, 3]) {
      const data = seed < 3 ? scattered(seed) : SHAPES.dense(90);
      const [once, twice] = [data.edges, [...data.edges, ...data.edges]].map(
        (edges) => {
          const positions = new Positions();
          positions.update({ ...data, edges }, name, {});
          finish(positions);
          return linesOf(positions, data);
        },
      );
      expect(twice).toEqual(once);
    }
  },
);
