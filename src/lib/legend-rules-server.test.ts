// @vitest-environment node
// The legend's lists of rules in a server render, where nobody knows the ground.
import { render } from "svelte/server";
import { expect, test } from "vitest";
import { styleWith } from "../../test/rules-stage.ts";
import { GraphLegend } from "./index.ts";

const found = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(([, one]) => one);

test("a server renders the lists of rules, named by ids of their own, with the light side of each pair", () => {
  const graphStyle = styleWith({
    nodeRules: [
      {
        by: "status",
        values: { draft: { color: { light: "#1d4ed8", dark: "#93c5fd" } } },
      },
    ],
    edgeRules: [
      {
        by: "status",
        domain: [0, 500],
        range: { width: [2, 8] },
      },
    ],
  });
  const { body } = render(GraphLegend, { props: { graphStyle } });
  const named = found(body, /aria-labelledby="([^"]*)"/g);
  expect(named).toHaveLength(2);
  expect(new Set(named).size).toBe(2);
  expect(found(body, / id="([^"]*)"/g)).toEqual(named);
  expect(body).toContain("draft");
  expect(body).toContain("from 0 to 500");
  expect(body).toContain('fill="#1d4ed8"');
  expect(body).not.toContain("#93c5fd");
});
