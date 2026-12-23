// Labels as they come by mistake: whole texts, and what is no text at all.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { SHAPES, VIEWS } from "../../../test/made-up.ts";
import { wholeView } from "../../../test/whole-view.ts";
import { Positions } from "./positions.ts";
import { UNSEEN } from "./seen.ts";

const LAYOUTS = ["hierarchy", "radial", "force"] as const;

const labelled = (label: unknown): GraphData => ({
  ...SHAPES.wide(20),
  nodes: SHAPES.wide(20).nodes.map((node) => ({
    ...node,
    label: label as string,
  })),
});

// Up to where a run rests
function settled(positions: Positions) {
  while (positions.run) {
    positions.run.step();
    positions.follow();
  }
}

test.each(LAYOUTS)(
  "under %s no more of a label is measured than is ever written",
  (layout) => {
    let longest = 0;
    const width = (text: string) => {
      longest = Math.max(longest, text.length);
      return 7 * text.length;
    };
    const positions = new Positions();
    positions.seen = () => ({ ...UNSEEN, width });
    positions.update(labelled("word ".repeat(500)), layout, {});
    settled(positions);
    expect(longest).toBeGreaterThan(0);
    expect(longest).toBeLessThanOrEqual(200);
  },
);

test("an application's own layout is given its own nodes, with their labels as they are", () => {
  const data = labelled("word ".repeat(500));
  let given: readonly unknown[] = [];
  new Positions().update(
    data,
    ({ nodes }) => {
      given = nodes;
      return new Map(nodes.map(({ id }, i) => [id, { x: i, y: 0 }]));
    },
    {},
  );
  expect(given.length).toBe(20);
  given.forEach((node, i) => expect(node).toBe(data.nodes[i]));
});

test.each(LAYOUTS)(
  "under %s a label that is a number is drawn as text, and one that is missing leaves the node without a name",
  (layout) => {
    const names = (label: unknown) =>
      wholeView(labelled(label), { view: VIEWS.wide, layout }).names();
    expect(new Set(names(42).map(({ label }) => label))).toEqual(
      new Set(["42"]),
    );
    expect(names(null)).toEqual([]);
    expect(names(undefined)).toEqual([]);
  },
);
