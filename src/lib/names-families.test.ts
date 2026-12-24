// The names of the heads of families where a graph stands on rings: each is read by all that hangs on it, and has its
// name on a ground over the lines of its fan.
import { describe, expect, test } from "vitest";
import { terminology } from "../../test/graphs.ts";
import { withFonts } from "../../test/label-stage.ts";
import { SHAPES, VIEWS } from "../../test/made-up.ts";
import { onDots, onEachOther } from "../../test/picture-checks.ts";
import { TREES } from "../../test/ringed.ts";
import { wholeView, type Written } from "../../test/whole-view.ts";
import type { GraphData } from "./data.ts";

withFonts();

const named = ({ nodes, edges }: GraphData): GraphData => ({
  nodes: nodes.map(({ id }, i) => ({ id, label: `Concept of kind ${i}` })),
  edges,
});

const GRAPHS = {
  "a terminology of 200": named(terminology(200)),
  "twelve to each of 200": SHAPES.wide(200),
  "a few very wide families among 300": named(
    TREES["a few very wide families"](300),
  ),
};

const seen = (data: GraphData, way?: "plain") =>
  wholeView(data, { view: VIEWS.wide, layout: "radial", way });

// By the ids of all that have some, how many stand under each
function childrenIn({ drawn }: ReturnType<typeof wholeView>) {
  const count = new Map<string, number>();
  drawn!.parents!.forEach((parent) =>
    count.set(parent, (count.get(parent) ?? 0) + 1),
  );
  return count;
}

const crosses = (
  { x, y, width, height }: Written,
  through: readonly { readonly x: number; readonly y: number }[],
) =>
  through.slice(1).some((to, i) =>
    Array.from({ length: 101 }, (_, k) => ({
      x: through[i].x + ((to.x - through[i].x) * k) / 100,
      y: through[i].y + ((to.y - through[i].y) * k) / 100,
    })).some(
      (at) => at.x > x && at.x < x + width && at.y > y && at.y < y + height,
    ),
  );

describe.each(Object.entries(GRAPHS))("on rings, %s", (_, data) => {
  const it = seen(data);
  const names = it.names();
  const children = childrenIn(it);

  test("most of the ten largest families have the name of their head in the whole view", () => {
    const largest = [...children]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id]) => id);
    const said = new Set(names.map(({ id }) => id));
    expect(largest.filter((id) => said.has(id)).length).toBeGreaterThan(5);
  });

  test("no name lies on another or on a dot, whole or closer", () => {
    for (const zoom of [1, 1.5, 2.25, 5, 11.4])
      expect([
        onEachOther(it.names(zoom)),
        onDots(it.names(zoom), it.dots(zoom)),
      ]).toEqual([[], []]);
  });

  test("while the view comes closer no name that shows goes or changes its side", () => {
    const lost: string[] = [];
    let before = new Map<string, string>();
    for (const zoom of [1, 1.1, 1.5, 2.25, 3.4, 5, 7.6, 11.4]) {
      const now = new Map(it.names(zoom).map(({ id, side }) => [id, side]));
      before.forEach((side, id) => {
        if (now.get(id) !== side) lost.push(`${id} ${side} at ${zoom}`);
      });
      before = now;
    }
    expect(lost).toEqual([]);
  });

  // Whom two lines lead to one sees without a name
  test("a node with fewer than three under it covers no more than six lines", () => {
    const lines = it.lines();
    const over = names
      .filter(({ id }) => id !== "n0" && (children.get(id) ?? 0) < 3)
      .filter(
        (name) =>
          lines.filter(({ through }) => crosses(name, through)).length > 6,
      );
    expect(over).toEqual([]);
  });

  test("the names of families that lie over their fans stand on a ground", () => {
    const plates = seen(data, "plain")
      .drawnLabels()
      .filter(({ does }) => does === "plate");
    const lines = it.lines();
    const over = names.filter(
      (name) =>
        (children.get(name.id) ?? 0) >= 3 &&
        lines.filter(({ through }) => crosses(name, through)).length > 6,
    );
    expect(over.length).toBeGreaterThan(0);
    const bare = over.filter(({ x, y, width, height }) => {
      const [right, down] = [x + width / 2, y + height / 2];
      return !plates.some(
        (plate) =>
          Math.abs(plate.x + plate.width / 2 - right) < plate.width / 2 &&
          Math.abs(plate.y + plate.height / 2 - down) < plate.height / 2,
      );
    });
    expect(bare).toEqual([]);
  });
});
