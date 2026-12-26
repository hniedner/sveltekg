// @vitest-environment node
// No key of a `Map` or `Set` of the package's is an id, a type or a label as the application gave it, where that is a
// number, a BigInt or a text of digits only, which whoever sends the data can choose so that all collide, or becomes a
// text of more than 16,383 letters. See foreign-keys.test.ts for what is drawn. What the watch cannot see: keys of plain objects, and what is compared without
// a `Map` or `Set`.
import { render } from "svelte/server";
import { expect, test, vi } from "vitest";
import {
  doubled,
  edges,
  GONE,
  grown,
  id,
  nodes,
  props,
  turned,
  TYPES,
  WORDS,
} from "../../test/foreign-graph.ts";
import { digits, watchKeys } from "../../test/foreign-keys.ts";
import {
  findNodes,
  GraphLayoutChooser,
  GraphLegend,
  GraphMenu,
  GraphSearch,
  GraphView,
  type GraphLayout,
} from "./index.ts";

test("a server renders and searches a graph without a key that is an application's number or a longer text", () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const watch = watchKeys();
  try {
    const views = [{}, turned, grown, { ondataissue: () => undefined }].map(
      (more) => render(GraphView, { props: { ...props, ...more } }).body,
    );
    const legend = {
      hidden: { node: [...TYPES, ...GONE], edge: [...TYPES, ...GONE] },
      ontoggle: () => undefined,
    };
    render(GraphLegend, {
      props: { ...legend, nodeTypes: TYPES, edgeTypes: TYPES },
    });
    render(GraphLegend, {
      props: { ...legend, graphStyle: props.graphStyle },
    });
    render(GraphSearch, { props: { nodes, onchoose: () => undefined } });
    const layouts = ["auto", ...WORDS] as GraphLayout[];
    render(GraphLayoutChooser, {
      props: { layouts, layout: "auto", onchoose: () => undefined },
    });
    const items = [...WORDS, "Open"].map((label) => ({
      ...{ label, onselect: () => undefined },
    }));
    render(GraphMenu, {
      props: {
        ...{ at: { x: 1, y: 1 }, items, label: "m" },
        onclose: () => undefined,
      },
    });
    findNodes(doubled, "node");
    findNodes(nodes, String(id(0)));
    findNodes(nodes, digits(2));
    render(GraphView, { props: { nodes: doubled, edges, label: "Anatomy" } });
    expect(views[0]).toContain("Graph as text: 7 nodes");
    expect(watch.seen()).toBeGreaterThan(100);
    expect(watch.found()).toEqual([]);
  } finally {
    watch.end();
  }
});
