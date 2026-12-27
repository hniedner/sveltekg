// @vitest-environment node
// `hidden` in a server's page. In a file of its own: a server render needs another environment than the rest
import { render } from "svelte/server";
import { expect, test } from "vitest";
import { UNCLEAR } from "../../test/unclear-hidden.ts";
import { GraphView } from "./index.ts";

const markupOf = (hidden: unknown) =>
  render(GraphView, {
    props: {
      nodes: [
        { id: "a", label: "Heart", type: "organ" },
        { id: "b", label: "Chest", type: "region" },
        { id: "s", label: "Secret name", type: "secret-type" },
      ],
      edges: [
        { source: "a", target: "b", type: "part_of" },
        { source: "a", target: "s", label: "Secret way" },
        { source: "a", target: "b", type: "secret-bond" },
      ],
      label: "Anatomy",
      hidden,
    } as never,
  }).body;

test("a server's page has nothing of a hidden type, nor of the edges of a hidden node", () => {
  const markup = markupOf({ node: ["secret-type"], edge: ["secret-bond"] });
  expect(markup).toContain("Anatomy: 2 nodes, 1 edge");
  expect(markup).toContain("Graph as text: 2 nodes, 1 edge");
  expect(markup).not.toMatch(/secret/i);
});

test.each(UNCLEAR)(
  "with hidden %s a server's page has the sentence and nothing of the graph",
  (_, make) => {
    const markup = markupOf(make().hidden);
    expect(markup).toContain("This graph cannot be shown.");
    expect(markup).not.toMatch(
      /Heart|Chest|Secret|Graph as text|\d (node|edge)/,
    );
  },
);
