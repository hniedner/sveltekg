// @vitest-environment node
// Plain Node, as a server render runs: no DOM and no WebGL.
import { render } from "svelte/server";
import { expect, test } from "vitest";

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
});

test("a server render of the legend has its names, entries and samples, and no style attribute", async () => {
  const { GraphLegend } = await import("./index.ts");
  const { body } = render(GraphLegend, {
    props: {
      graphStyle: {
        nodeTypes: { organ: { shape: "square", color: "#d00000" } },
        edgeTypes: { is_a: { width: 4 } },
      },
      labels: { nodes: { organ: "Organ" }, edges: { is_a: "is a" } },
      hidden: { edges: ["is_a"] },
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
