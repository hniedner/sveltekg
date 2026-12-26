// As foreign-keys-server.test.ts, for what is drawn: under jsdom, with a drawing that only notes what it is asked for. Of
// the real drawing only what it makes of the data is run: the graph it draws and the reading of its names. What the watch
// cannot see: keys of plain objects, what is compared without a `Map` or `Set`, and drawing.ts and what it alone calls.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { stage, withFonts } from "../../test/label-stage.ts";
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
import { usableData } from "./data.ts";
import { toGraph } from "./graph.ts";
import {
  findNodes,
  GraphLayoutChooser,
  GraphLegend,
  GraphMenu,
  GraphSearch,
  GraphView,
  type GraphLayout,
  type LayoutFunction,
} from "./index.ts";
import { namingOf } from "./layout/naming.ts";
import { readGraph } from "./names/graph.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LAYOUTS = [
  ...["auto", "force", "hierarchy", "radial", "concentric", "grid"],
] as GraphLayout[];
const settled = async () => {
  flushSync();
  await tick();
  flushSync();
};
const press = async (element: () => Element | null, ...keys: string[]) => {
  for (const key of keys) {
    const on = element();
    if (on) await fireEvent.keyDown(on, { key });
    await settled();
  }
};

test("a graph that is drawn, changed and moved about has no key that is an application's number or a longer text", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const watch = watchKeys();
  const own: LayoutFunction = (data) =>
    watch.exempt(
      new Map(data.nodes.map((node, i) => [node.id, { x: 90 * i, y: i * i }])),
    );
  try {
    const it = await drawnGraph({
      ...props,
      layoutOptions: { center: [id(1), id(2), id(3)], hierarchyTypes: TYPES },
      onnodeclick: () => undefined,
      onnodecontextmenu: () => undefined,
    });
    expect(it.shown()).toHaveLength(7);
    // What the drawing makes of the data that it is given
    const read = () => {
      const [data, styles, places] = it.showing();
      readGraph(toGraph(data, styles, places), namingOf(data), new Map());
    };
    for (const layout of [...LAYOUTS, own]) {
      for (const data of [{ nodes: doubled, edges }, turned, grown]) {
        await it.change({ ...data, layout });
        await settled();
        read();
      }
      it.graph.flyTo(id(1));
      await settled();
      it.graph.fitNodes([id(0), id(1), GONE[0], GONE[1]]);
      await settled();
      it.graph.relayout();
      await settled();
    }
    // Without the options, with other marks, and with another node hidden
    await it.change({ layoutOptions: {}, layout: "radial" });
    await it.change({
      ...{ selected: [id(3)], spotlight: id(1), pointedNode: id(5) },
      showNode: (node) => node.id !== id(2),
    });
    await settled();
    const [{ nodes: given }] = it.showing();
    it.point(given[0]);
    it.events().onDragStart(given[1], { x: 0, y: 0 }, () => undefined);
    it.events().onDrag(given[1], { x: 40, y: 40 });
    await settled();
    const current = () => document.querySelector<HTMLElement>(".skg-current");
    current()?.focus();
    await press(
      current,
      ...["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Enter", " "],
    );
    const details = document.querySelector("details")!;
    details.open = true;
    await fireEvent(details, new Event("toggle"));
    await settled();
    expect(document.querySelectorAll(".skg-item").length).toBeGreaterThan(5);
    for (const css of [".skg-link", ".skg-name", ".skg-actions"]) {
      await fireEvent.click(document.querySelector(`.skg-item ${css}`)!);
      await settled();
    }
    await it.change({ ...turned });
    await settled();
    it.leave();
    expect(watch.seen()).toBeGreaterThan(100);
    expect(watch.found()).toEqual([]);
  } finally {
    watch.end();
  }
});

test("the parts beside a graph, used, have no key that is an application's number or a longer text", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const watch = watchKeys();
  try {
    // Without WebGL2 the text is all there is, and open
    const view = render(GraphView, {
      ...{ ...props, onnodeclick: () => undefined },
    });
    await screen.findByText(/^Graph as text: /);
    for (const data of [turned, grown]) {
      await view.rerender(data);
      await settled();
    }
    view.unmount();
    const hidden = { node: [...TYPES, ...GONE], edge: [...TYPES, ...GONE] };
    for (const types of [
      { nodeTypes: TYPES, edgeTypes: TYPES },
      { graphStyle: props.graphStyle },
    ]) {
      const legend = render(GraphLegend, {
        ...{ ...types, hidden, ontoggle: () => undefined },
      });
      for (const entry of screen.getAllByRole("button"))
        await fireEvent.click(entry);
      await legend.rerender({ hidden: { node: [TYPES[1]] } });
      await settled();
      legend.unmount();
    }
    const search = render(GraphSearch, { nodes, onchoose: () => undefined });
    const field = () => screen.getByRole("combobox");
    await fireEvent.input(field(), { target: { value: "node" } });
    await press(field, "ArrowDown", "ArrowDown", "ArrowUp");
    await search.rerender({ nodes: grown.nodes });
    await settled();
    await press(field, "Enter");
    for (const typed of [digits(5), "7000"]) {
      await fireEvent.input(field(), { target: { value: typed } });
      await settled();
    }
    search.unmount();
    findNodes(doubled, "node");
    const layouts = ["auto", ...WORDS] as GraphLayout[];
    const chooser = render(GraphLayoutChooser, {
      ...{ layouts, layout: "auto", onchoose: () => undefined },
    });
    await chooser.rerender({ layout: layouts[2] });
    chooser.unmount();
    const items = [...WORDS, "Open"].map((label) => ({
      ...{ label, onselect: () => undefined },
    }));
    const menu = render(GraphMenu, {
      ...{ at: { x: 1, y: 1 }, items, label: "m" },
      onclose: () => undefined,
    });
    const open = () => screen.queryByRole("menu");
    await press(open, "ArrowDown", "End", "Home", "o");
    await menu.rerender({ items: [...items].reverse() });
    await settled();
    await press(open, "Enter");
    menu.unmount();
    expect(watch.seen()).toBeGreaterThan(100);
    expect(watch.found()).toEqual([]);
  } finally {
    watch.end();
  }
});

describe("what is written on the drawing", () => {
  withFonts();

  test("the names of the nodes and the label of an edge have no key that is an application's", () => {
    const watch = watchKeys();
    try {
      const data = usableData(nodes, edges);
      // In one column, with room for each name
      const places = new Map(
        data.nodes.map(({ id }, i) => [id, { x: 0, y: -60 * i }]),
      );
      const it = stage(data, places);
      const written = data.edges.map((_, index) => {
        it.hoverEdge(index);
        return it.texts();
      });
      it.show(data);
      it.look();
      expect(written.flat()).toContain(digits(200 + 4));
      expect(watch.seen()).toBeGreaterThan(100);
      expect(watch.found()).toEqual([]);
    } finally {
      watch.end();
    }
  });
});
