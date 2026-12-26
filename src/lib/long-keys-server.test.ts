// @vitest-environment node
// Node takes all texts of one length of more than 16,383 characters for one another where it looks them up, so that
// thousands of them hold a server up. What is that long is no id and no type, and is passed over before it is looked up.
import { render } from "svelte/server";
import { expect, test } from "vitest";
import {
  GraphLayoutChooser,
  GraphLegend,
  GraphView,
  type GraphEdge,
  type GraphLegendProps,
  type GraphNode,
  type GraphViewProps,
} from "./index.ts";
import { Positions } from "./layout/positions.ts";

const MANY = 3_000;
const many = <Item>(length: number, item: (index: number) => Item) =>
  Array.from({ length }, (_, index) => item(index));

// Texts that no test has had before, of one length, that differ at their ends alone, and flat as `JSON.parse` gives them
let made = 0;
const texts = (length: number, count = MANY): string[] =>
  JSON.parse(
    JSON.stringify(many(count, () => `${made++}`.padStart(length, "t"))),
  ) as string[];

const HEART = { id: "a", label: "Heart" };
const AORTA = { id: "b", label: "Aorta" };
const TWO = [HEART, AORTA];
const ONE_EDGE = [{ source: "a", target: "b", type: "is_a" }];
const view = (props: Partial<GraphViewProps>) =>
  render(GraphView, {
    props: { nodes: TWO, edges: ONE_EDGE, label: "Anatomy", ...props },
  }).body;
const legend = (props: GraphLegendProps) =>
  render(GraphLegend, { props: { ontoggle: () => undefined, ...props } }).body;

const short = many(2_000, (i) => ({ id: `n${i}`, label: "" }));
const between = (i: number) => ({
  source: `n${i % 2_000}`,
  target: `n${(i * 7 + 1) % 2_000}`,
});

/** What is rendered, made from texts of a length; only the rendering itself is timed */
type Scene = (length: number) => () => string;

const timed = (render: () => string) => {
  const from = performance.now();
  const body = render();
  return { body, took: performance.now() - from };
};

test.each<[string, Scene, RegExp]>([
  [
    "3,000 nodes each with a type of its own",
    (length) => {
      const nodes = texts(length).map((type, i) => ({
        ...{ id: `n${i}`, label: "", type },
      }));
      return () => view({ nodes: [...TWO, ...nodes] });
    },
    /2 nodes, 1 edge/,
  ],
  [
    "3,000 edges each with a type of its own",
    (length) => {
      const edges = texts(length).map((type, i) => ({ ...between(i), type }));
      return () => view({ nodes: short, edges });
    },
    /2000 nodes, 0 edges/,
  ],
  [
    "3,000 edges each with a label of its own",
    (length) => {
      const edges = texts(length).map((label, i) => ({ ...between(i), label }));
      return () => view({ nodes: short, edges });
    },
    /2000 nodes, 0 edges/,
  ],
  [
    "3,000 nodes each with an id of its own",
    (length) => {
      const nodes = texts(length).map((id): GraphNode => ({ id, label: "" }));
      return () => view({ nodes: [...TWO, ...nodes] });
    },
    /2 nodes, 1 edge/,
  ],
  [
    "3,000 edges from no node",
    (length) => {
      const edges = texts(length).map((source): GraphEdge => ({
        source,
        target: "a",
      }));
      return () => view({ edges: [...ONE_EDGE, ...edges] });
    },
    /2 nodes, 1 edge/,
  ],
  [
    "3,000 edges to no node",
    (length) => {
      const edges = texts(length).map((target): GraphEdge => ({
        source: "a",
        target,
      }));
      return () => view({ edges: [...ONE_EDGE, ...edges] });
    },
    /2 nodes, 1 edge/,
  ],
  [
    "one long id among short ones, and 3,000 edges from no node",
    (length) => {
      const [id, ...others] = texts(length, MANY + 1);
      const edges = others.map((source): GraphEdge => ({
        source,
        target: "a",
      }));
      const nodes = [...TWO, { id, label: "" }];
      return () => view({ nodes, edges: [...ONE_EDGE, ...edges] });
    },
    / 1 edge/,
  ],
  [
    "3,000 selected ids",
    (length) => {
      const selected = [...texts(length), "b"];
      return () => view({ selected, onnodeclick: undefined });
    },
    /Aorta, selected/,
  ],
  [
    "a legend of 3,000 types of nodes",
    (length) => {
      const nodeTypes = [...texts(length), "organ"];
      return () => legend({ nodeTypes, edgeTypes: [] });
    },
    /organ/,
  ],
  [
    "a legend of 3,000 types of edges",
    (length) => {
      const edgeTypes = [...texts(length), "is_a"];
      return () => legend({ nodeTypes: [], edgeTypes });
    },
    /is_a/,
  ],
  [
    "a legend with 3,000 hidden types of nodes",
    (length) => {
      const node = [...texts(length), "organ"];
      return () =>
        legend({ nodeTypes: ["organ"], edgeTypes: [], hidden: { node } });
    },
    /aria-pressed="false"/,
  ],
  [
    "a legend with 3,000 hidden types of edges",
    (length) => {
      const edge = [...texts(length), "is_a"];
      return () =>
        legend({ nodeTypes: [], edgeTypes: ["is_a"], hidden: { edge } });
    },
    /aria-pressed="false"/,
  ],
  [
    "a chooser of 3,000 layouts that there are not",
    (length) => {
      const layouts = ["grid", ...texts(length)] as ["grid"];
      const onchoose = () => undefined;
      return () =>
        render(GraphLayoutChooser, {
          props: { layouts, layout: "grid", onchoose },
        }).body;
    },
    /<option[^>]* selected[^>]*>[^a-zA-Z]*Grid/,
  ],
])(
  "%s, of more than 16,383 characters, hold a server up no longer than short ones",
  (_, scene, usable) => {
    timed(scene(10));
    const short = timed(scene(10)).took;
    const { body, took } = timed(scene(17_000));
    // By the fault it was seconds; a busy machine makes both slower
    expect(took).toBeLessThan(3 * short + 1_000);
    expect(body).toMatch(usable);
    expect(body.length).toBeLessThan(2_000_000);
  },
  60_000,
);

// What is that long is used, and no key may be made of it that is longer
test.each(["hierarchy", "radial"] as const)(
  "3,000 ids of 16,383 characters that come again in another order are taken up in %s about as soon as short ones",
  (layout) => {
    const again = (length: number) => {
      const ids = texts(length);
      const nodes = ids.map((id) => ({ id, label: "" }));
      const edges = ids
        .slice(1)
        .map((target, i) => ({ source: ids[i >> 1], target, type: "is_a" }));
      const positions = new Positions();
      positions.update({ nodes, edges }, layout, {});
      const turned = {
        nodes: nodes.map((node) => ({ ...node })).reverse(),
        edges: edges.map((edge) => ({ ...edge })).reverse(),
      };
      const from = performance.now();
      const { positions: places } = positions.update(turned, layout, {});
      return { places, took: performance.now() - from };
    };
    again(10);
    const short = again(10).took;
    const { places, took } = again(16_383);
    expect(took).toBeLessThan(3 * short + 1_000);
    expect(places.size).toBe(MANY);
  },
  60_000,
);
