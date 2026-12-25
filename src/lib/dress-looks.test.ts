// The graph in the looks that reach the drawing: by what it is drawn on, by how small it is drawn, and by what the
// application says, as it changes. The drawing itself needs WebGL2; what it reads is this graph.
import { expect, onTestFinished, test } from "vitest";
import type { GraphData } from "./data.ts";
import { dressed } from "./dress.ts";
import { Keys } from "./graph.ts";
import type { RunOf } from "./layout/drawn.ts";
import { resolveStyles, type StyleRules } from "./style.ts";

const data: GraphData = {
  nodes: ["child", "parent", "other"].map((id) => ({ id, label: id })),
  edges: [
    { source: "child", target: "parent", type: "is_a" },
    { source: "child", target: "other", type: "part_of" },
  ],
};
const places = new Map([
  ["child", { x: 0, y: 0 }],
  ["parent", { x: 40, y: 80 }],
  ["other", { x: -40, y: 80 }],
]);
// As a hierarchy says it: the first edge is of its outline
const ranked: RunOf = ({ type }) => ({ isMain: type === "is_a" });

const WHITE = "rgb(255, 255, 255)";
const BLACK = "rgb(0, 0, 0)";

function drawn(ground: string, rules: StyleRules = {}, share = 1) {
  const container = document.body.appendChild(document.createElement("div"));
  onTestFinished(() => container.remove());
  container.style.backgroundColor = ground;
  let small = share;
  const dress = dressed(container, new Keys(), () => small);
  dress.make(data, resolveStyles(data, rules), places, ranked);
  const edge = (index: number) =>
    dress.graph().getEdgeAttributes(String(index));
  return {
    dress,
    outline: () => edge(0),
    other: () => edge(1),
    // What the drawing does after it has drawn
    again(to: { ground?: string; share?: number }) {
      if (to.ground !== undefined) container.style.backgroundColor = to.ground;
      small = to.share ?? small;
      dress.sight();
    },
  };
}

// How bright a colour of six digits is, from 0 to 765
const brightness = (color: string) =>
  [1, 3, 5].reduce((sum, at) => sum + parseInt(color.slice(at, at + 2), 16), 0);

const tone = (it: ReturnType<typeof drawn>) => {
  const [outline, other] = [it.outline(), it.other()].map(({ color }) =>
    brightness(color),
  );
  return outline < other ? "dark lines" : "light lines";
};

// The outline is what stands out most: dark on a light ground, light on a dark one
test.each([
  ["white", WHITE, "dark lines"],
  ["black", BLACK, "light lines"],
  ["a dark blue", "rgb(30, 30, 60)", "light lines"],
  ["pure blue, which is dark to the eye", "rgb(0, 0, 255)", "light lines"],
  ["pure green, which is light to the eye", "rgb(0, 220, 0)", "dark lines"],
  ["a black that lets the page through", "rgba(0, 0, 0, 0)", "dark lines"],
  ["nothing", "", "dark lines"],
])("on %s the lines of a hierarchy are %s", (_, ground, wanted) => {
  expect(tone(drawn(ground))).toBe(wanted);
});

test("the lines follow when the ground under a drawn graph changes, and back", () => {
  const it = drawn(WHITE);
  const light = [it.outline().color, it.other().color];
  it.again({ ground: BLACK });
  expect(tone(it)).toBe("light lines");
  it.again({ ground: WHITE });
  expect([it.outline().color, it.other().color]).toEqual(light);
});

test("where all is drawn smaller the outline stays a pixel wide, the other lines do not grow", () => {
  const it = drawn(WHITE);
  const full = [it.outline().width, it.other().width];
  it.again({ share: 0.25 });
  expect(it.outline().width * 0.25).toBeGreaterThanOrEqual(1);
  expect(it.other().width).toBe(full[1]);
  it.again({ share: 1 });
  expect([it.outline().width, it.other().width]).toEqual(full);
});

test("an outline drawn very small is not widened beyond what its dots can bear", () => {
  expect(drawn(WHITE, {}, 0.05).outline().width).toBe(5);
});

test("a colour and a width that the application gives stay on any ground and at any size", () => {
  const edge = { color: "#ff0000", width: 3 };
  const it = drawn(WHITE, { graphStyle: { edge } });
  it.again({ ground: BLACK, share: 0.1 });
  expect(it.outline()).toMatchObject(edge);
});

test("styles that change are those that a later change of the ground keeps", () => {
  const it = drawn(WHITE);
  const red = { graphStyle: { edge: { color: "#ff0000" } } };
  it.dress.again(resolveStyles(data, red));
  expect(it.outline().color).toBe("#ff0000");
  it.again({ ground: BLACK });
  expect(it.outline().color).toBe("#ff0000");
});

test("nodes that are put elsewhere keep their lines, unless the layout tells of others", () => {
  const it = drawn(WHITE);
  const where = () => it.dress.graph().mapNodes((_, { x, y }) => [x, y]);
  const moved = new Map(
    [...places].map(([id, { x, y }]) => [id, { x: y, y: x }]),
  );
  it.dress.place(moved, undefined);
  expect(where()).toEqual([...moved.values()].map(({ x, y }) => [x, y]));
  expect(it.outline().path).toBe("line");
  it.dress.place(moved, () => ({ line: { along: "y", from: 0.3, to: 0.7 } }));
  expect(it.outline()).toMatchObject({
    path: "ranks",
    ranks: { along: "y", from: 0.3, to: 0.7 },
  });
});

test("while nodes move the drawing library is told of their places alone, so it does no more than it must", () => {
  const it = drawn(WHITE);
  const told: unknown[] = [];
  it.dress
    .graph()
    .on("eachNodeAttributesUpdated", (what) =>
      told.push(what?.hints?.attributes),
    );
  it.dress.place(places, undefined);
  expect(told).toEqual([["x", "y"]]);
});
