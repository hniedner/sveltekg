// Nodes that stay when others are hidden are drawn as large as their own distances allow: that a layout grants the
// crowd it has placed holds no longer for the few. Over the view and its measure as the drawing has them, with a fake
// drawing library (test/view-stage.ts).
import { expect, test } from "vitest";
import type { GraphData } from "./data.ts";
import { Positions } from "./layout/positions.ts";
import { present, type Shown } from "./present.ts";
import { resolveStyles } from "./style.ts";
import type { GraphLayout, GraphNode } from "./types.ts";
import { visibleData } from "./visible.ts";
import { distance, spot, terminology } from "../../test/graphs.ts";
import { staged } from "../../test/view-stage.ts";

const SIZE = 1245;
const FEW = 20;

type Drawing = Parameters<typeof present>[0];

// A graph that is drawn and seen whole, and what a user meets of it when the application hides some of it
function drawn(data: GraphData, layout: GraphLayout) {
  const { size } = resolveStyles(data, {});
  const positions = new Positions();
  let seen: ReturnType<typeof staged>;
  let shown: Shown | undefined;
  let visible = data;
  const drawing: Drawing = {
    // As the drawing does: it measures what it is given by what the layout says of it
    show(of, _, at, { apart, inPixels }) {
      if (seen) seen.show(of, at);
      else seen = staged(of, at, size);
      seen.it.measure(size, undefined, apart, inPixels);
    },
    restyle: () => seen.it.measure(size),
    fit: (at) => seen.it.fit(at),
    // Only told of the end here
    place: (at, _, still) => seen.arrive(at, still),
    stay: () => seen.it.stay(),
    fitTo: () => undefined,
    jumpTo: () => undefined,
    glideTo: () => undefined,
    zoom: () => undefined,
  };
  function show(
    showNode?: (node: GraphNode) => boolean,
    whole = false,
    now = data,
    still = true,
  ) {
    visible = visibleData(now, showNode);
    shown = present(
      drawing,
      positions,
      shown,
      {
        data: now,
        visible,
        layout,
        layoutOptions: {},
        styles: resolveStyles(visible, {}),
      },
      { anew: false, whole, zoom: 0, still },
    );
    if (!still) drawing.place(positions.glide(1)!, true, false);
  }
  show();
  return {
    show,
    /** The radius the nodes are drawn with */
    radius: () => size * seen.it.share(1),
    size,
    /** Where the nodes that are drawn are seen */
    spots: () => seen.it.spots(),
    apart: seen!.apart,
    places: shown!.positions,
  };
}

// So many nodes that are as far from each other as the picture lets them be, each the furthest from those before it
function farApart(places: Shown["positions"]): Set<string> {
  const at = spot(places);
  const found = ["n0"];
  const nearest = (id: string) =>
    Math.min(...found.map((other) => distance(at(id), at(other))));
  while (found.length < FEW) {
    const [next] = [...places.keys()].sort((a, b) => nearest(b) - nearest(a));
    found.push(next);
  }
  return new Set(found);
}

// Those few, by their ids or by a type of their own, as the legend hides all others
function crowd(layout: GraphLayout) {
  const plain = terminology(SIZE);
  const few = farApart(drawn(plain, layout).places);
  const data: GraphData = {
    edges: plain.edges,
    nodes: plain.nodes.map((node) => ({
      ...node,
      type: few.has(node.id) ? "kept" : "other",
    })),
  };
  return { data, few };
}

const BY = {
  "their ids": (few: Set<string>) => (node: GraphNode) => few.has(node.id),
  "a hidden type": () => (node: GraphNode) => node.type === "kept",
};

test.each<[GraphLayout, keyof typeof BY]>([
  ["radial", "their ids"],
  ["radial", "a hidden type"],
  ["hierarchy", "their ids"],
])(
  "%s: the few that stay, chosen by %s, are drawn at their size, also when the graph is shown whole again",
  (layout, by) => {
    const { data, few } = crowd(layout);
    const graph = drawn(data, layout);
    const before = graph.radius();
    graph.show(BY[by](few));
    expect(graph.spots().size).toBe(FEW);
    // Their distances give the room: 2.5 diameters and more between the nearest two
    const stay = [...few].map((id) => graph.places.get(id)!);
    const gaps = stay.flatMap((a, i) =>
      stay.slice(i + 1).map((b) => graph.apart(a, b)),
    );
    expect(Math.min(...gaps)).toBeGreaterThan(5 * graph.size);
    expect(graph.radius()).toBeGreaterThan(3 * before);
    expect(graph.radius()).toBeCloseTo(graph.size, 6);
    graph.show(BY[by](few), true);
    expect(graph.radius()).toBeCloseTo(graph.size, 6);
  },
);

test.each<GraphLayout>(["radial", "hierarchy"])(
  "%s: nodes that stay do not move when others are hidden or come back, and then have the sizes they had",
  (layout) => {
    const { data, few } = crowd(layout);
    const graph = drawn(data, layout);
    const [before, spots] = [graph.radius(), graph.spots()];
    graph.show(BY["their ids"](few));
    for (const [id, place] of graph.spots())
      expect(distance(place, spots.get(id)!)).toBeLessThan(1e-6);
    graph.show();
    expect(graph.radius()).toBeCloseTo(before, 6);
    expect(graph.spots()).toEqual(spots);
  },
);

test.each<GraphLayout>(["radial", "hierarchy"])(
  "%s: one leaf of a large graph that is hidden changes the size of the others by less than a twentieth",
  (layout) => {
    const data = terminology(SIZE);
    const graph = drawn(data, layout);
    const before = graph.radius();
    const parents = new Set(data.edges.map(({ target }) => target));
    const leaf = data.nodes.findLast(({ id }) => !parents.has(id))!.id;
    graph.show(({ id }) => id !== leaf);
    expect(graph.spots().size).toBe(SIZE - 1);
    expect(graph.radius() / before).toBeGreaterThan(0.95);
    expect(graph.radius() / before).toBeLessThan(1.05);
  },
);

// Children of a node that is seen, which begin on its place and glide to theirs
test.each<GraphLayout>(["radial", "hierarchy"])(
  "%s: where some are hidden, nodes that come with a glide have the size they have without one",
  (layout) => {
    const old = terminology(170);
    const added = Array.from({ length: 200 }, (_, i) => `new${i}`);
    const grown: GraphData = {
      nodes: [...old.nodes, ...added.map((id) => ({ id, label: id }))],
      edges: [
        ...old.edges,
        ...added.map((source) => ({ source, target: "n162" })),
      ],
    };
    // Far from each other among those that are hidden
    const few = new Set(
      old.nodes.filter((_, i) => i % 9 === 0).map(({ id }) => id),
    );
    const isSeen = ({ id }: GraphNode) => few.has(id) || id.startsWith("new");
    const radiusWith = (still: boolean) => {
      const graph = drawn(old, layout);
      graph.show(isSeen);
      graph.show(isSeen, false, grown, still);
      expect(graph.spots().size).toBe(few.size + 200);
      return graph.radius();
    };
    expect(radiusWith(false)).toBeCloseTo(radiusWith(true), 6);
  },
);
