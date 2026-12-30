// @vitest-environment node
// A server render, where nobody knows the ground.
import { render } from "svelte/server";
import { expect, test } from "vitest";
import { styleWith } from "../../test/rules-stage.ts";
import { GraphLegend } from "./index.ts";

test("a legend that is rendered on a server has the light side of each pair", () => {
  const graphStyle = styleWith({
    nodeTypes: { organ: { color: { light: "#1d4ed8", dark: "#93c5fd" } } },
    edgeTypes: { part_of: { color: { light: "#7c2d12", dark: "#fdba74" } } },
  });
  const { body } = render(GraphLegend, { props: { graphStyle } });
  expect(body).toContain('fill="#1d4ed8"');
  expect(body).toContain('stroke="#7c2d12"');
  expect(body).not.toMatch(/#93c5fd|#fdba74/);
});
