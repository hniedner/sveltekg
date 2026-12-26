// @vitest-environment node
// No key of a `Map` or `Set` of the package's is an id or a type as the application gave it, where that is a number,
// which whoever sends the data can choose so that all collide, or becomes a text of more than 16,383 letters. See
// foreign-keys.test.ts for what is drawn. What the watch cannot see: keys of plain objects, and what is compared without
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
} from "../../test/foreign-graph.ts";
import { number, text, watchKeys } from "../../test/foreign-keys.ts";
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
      hidden: { node: [TYPES[0], GONE[0]], edge: [TYPES[1], GONE[1]] },
      ontoggle: () => undefined,
    };
    render(GraphLegend, {
      props: { ...legend, nodeTypes: TYPES, edgeTypes: TYPES },
    });
    render(GraphLegend, {
      props: { ...legend, graphStyle: props.graphStyle },
    });
    render(GraphSearch, { props: { nodes, onchoose: () => undefined } });
    const layouts = ["auto", number(70), text(71)] as GraphLayout[];
    render(GraphLayoutChooser, {
      props: { layouts, layout: "auto", onchoose: () => undefined },
    });
    const items = [number(80), text(81), "Open"].map((label) => ({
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
    render(GraphView, { props: { nodes: doubled, edges, label: "Anatomy" } });
    expect(views[0]).toContain("Graph as text: 7 nodes");
    expect(watch.seen()).toBeGreaterThan(100);
    expect(watch.found()).toEqual([]);
  } finally {
    watch.end();
  }
});
