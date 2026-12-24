// @vitest-environment node
// Plain Node, as a server render runs: no DOM and no WebGL.
import { render } from "svelte/server";
import { expect, test } from "vitest";
import MapHost from "../../test/MapHost.svelte";
import { unusable } from "../../test/unusable-words.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";

test("importing the package does not touch the drawing library", async () => {
  // Importing sigma here throws "WebGL2RenderingContext is not defined"
  await expect(import("./index.ts")).resolves.toHaveProperty("GraphView");
});

test("a server render names the group and draws nothing", async () => {
  const { GraphView } = await import("./index.ts");
  const { body } = render(GraphView, {
    props: {
      nodes: [{ id: "a", label: "Heart" }],
      edges: [],
      label: "Anatomy",
    },
  });
  expect(body).toContain('role="group"');
  expect(body).toContain('aria-label="Anatomy"');
  expect(body).not.toContain("<canvas");
  // The server cannot know whether the browser has WebGL2, nor whether only in software
  expect(body).not.toContain("skg-notice");
});

// Comments of Svelte's own and opening tags may stand between the status and its words
test("a server render has the status in which the view says of itself, empty or with its words", async () => {
  const { GraphView } = await import("./index.ts");
  const body = (nodes: { id: string; label: string }[]) =>
    render(GraphView, { props: { nodes, edges: [], label: "Anatomy" } }).body;
  expect(body([{ id: "a", label: "Heart" }])).toMatch(
    /role="status"[^>]*>(?:<!--[^>]*-->|\s)*<\/div>/,
  );
  expect(body([])).toMatch(
    /role="status"[^>]*>(?:<!--[^>]*-->|<[a-z][^>]*>|\s)*No graph to show/,
  );
});

// The drawing and its buttons are in the server's markup, which jsdom's page has not without WebGL2
test.each(unusable(DEFAULT_MESSAGES))(
  "%s leave the drawing, its buttons and its keys their own names",
  async (_, messages) => {
    const { GraphView } = await import("./index.ts");
    const props = {
      nodes: [{ id: "a", label: "Heart" }],
      edges: [],
      label: "Anatomy",
    };
    const markup = (more: object) =>
      render(GraphView, { props: { ...props, ...more } }).body;
    const own = markup({});
    for (const name of ["Anatomy: 1 node, 0 edges", "View", "Zoom in"])
      expect(own).toContain(`aria-label="${name}"`);
    expect(() => markup({ messages })).not.toThrow();
    expect(markup({ messages })).toBe(own);
  },
);

test("a server render of the chooser has its label, its names and the current layout", async () => {
  const { GraphLayoutChooser } = await import("./index.ts");
  const { body } = render(GraphLayoutChooser, {
    props: {
      layouts: ["auto", "grid"],
      layout: "grid",
      resolved: "grid",
      onchoose: () => {},
    },
  });
  // Svelte's own comments, which hold no letters, may stand before a text
  expect(body).toMatch(/<label[^>]*>[^a-zA-Z]*Layout/);
  expect(body).toContain("Automatic");
  expect(body).toMatch(/<option[^>]* selected[^>]*>[^a-zA-Z]*Grid/);
  expect(body.match(/<option[^>]* selected/g)).toHaveLength(1);
});

test("a server render of the chooser without a layout has none of its layouts chosen", async () => {
  const { GraphLayoutChooser } = await import("./index.ts");
  const { body } = render(GraphLayoutChooser, {
    props: {
      layouts: ["auto", "grid"],
      layout: undefined,
      onchoose: () => {},
    },
  });
  const chosen = body.match(/<option[^>]* selected[^>]*>[^<]*/g);
  expect(chosen).toHaveLength(1);
  expect(chosen![0]).not.toMatch(/Automatic|Grid/);
});

test("a server render of the legend has its names, entries and samples, and no style attribute", async () => {
  const { GraphLegend } = await import("./index.ts");
  const { body } = render(GraphLegend, {
    props: {
      graphStyle: {
        nodeTypes: { organ: { shape: "square", color: "#d00000" } },
        edgeTypes: { is_a: { width: 4 } },
      },
      typeLabels: { node: { organ: "Organ" }, edge: { is_a: "is a" } },
      hidden: { edge: ["is_a"] },
      ontoggle: () => {},
    },
  });
  for (const text of ["Legend", "Nodes", "Edges", "Organ", "is a"])
    expect(body).toContain(text);
  expect(body.match(/<svg/g)).toHaveLength(2);
  expect(body).not.toMatch(/\sstyle=/);
});

test("a server render of the search has its label and a closed combobox, and no style attribute", async () => {
  const { GraphSearch } = await import("./index.ts");
  const { body } = render(GraphSearch, {
    props: { nodes: [{ id: "a", label: "Heart" }], onchoose: () => {} },
  });
  expect(body).toContain("Find a node");
  expect(body).toMatch(/<input[^>]* role="combobox"/);
  expect(body).toContain('aria-expanded="false"');
  expect(body).not.toContain("Heart");
  expect(body).not.toMatch(/\sstyle=/);
});

test("a server render of the menu has nothing of it while it is closed, and no style attribute when it is open", async () => {
  const { GraphMenu } = await import("./index.ts");
  const rendered = (at?: { x: number; y: number }) =>
    render(GraphMenu, {
      props: {
        at,
        items: [{ label: "Expand", onselect: () => {} }],
        label: "Heart",
        onclose: () => {},
      },
    }).body;
  expect(rendered()).not.toContain("Expand");
  expect(rendered({ x: 1, y: 2 })).not.toMatch(/\sstyle=/);
});

test("a server render of a graph with an overview map has what else lies over the drawing, but no map, and no style attribute", async () => {
  await expect(import("./index.ts")).resolves.toHaveProperty("GraphMinimap");
  const { body } = render(MapHost, {
    props: { nodes: [{ id: "a", label: "Heart" }] },
  });
  expect(body).toContain("Words of its own");
  expect(body).not.toContain("Overview of the graph");
  expect(body).not.toContain("skg-minimap");
  expect(body).not.toMatch(/\sstyle=/);
});
