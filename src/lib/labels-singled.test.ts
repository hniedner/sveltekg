// Where the name of a node that is singled out is written, and which names give way to it.
import { expect, test } from "vitest";
import { SIZE, stage, withFonts, type Ink } from "../../test/label-stage.ts";
import type { Place } from "./layout/place.ts";

withFonts();

// No layout has left room for the names: each takes any side. The view is 800 by 1600 px, one pixel to a unit, and a
// place at x, y is seen at 100 + x, 600 - y
function written(nodes: [id: string, x: number, y: number, label?: string][]) {
  const data = {
    nodes: nodes.map(([id, , , label]) => ({
      id,
      label: label ?? `Name ${id}`,
    })),
    edges: [],
  };
  const all = stage(data, new Map(nodes.map(([id, x, y]) => [id, { x, y }])));
  const order = nodes.map(([id]) => id);
  all.it.moved({
    arrived: true,
    naming: { order, ranks: new Map(), parents: new Map() },
  });
  return all;
}

const isOnDot = (ink: Ink, { x, y }: Place) =>
  Math.hypot(
    Math.max(ink.x - x, 0, x - ink.x - ink.width),
    Math.max(Math.abs(ink.y - y) - ink.height / 2, 0),
  ) < SIZE;

const fills = (all: Ink[]) => all.filter(({ does }) => does === "fill");

test.each([
  ["right", 670, 0],
  ["left", -70, 0],
  ["top", 300, 590],
  ["bottom", 300, -990],
  ["very top", 300, 596],
])(
  "with labels off, a selected name by the %s edge is all in view and not on its node",
  (_, x, y) => {
    const { way, mark, look, spot } = written([
      ["a", x, y, "A long name here"],
    ]);
    way("off");
    mark("a", "selected");
    const lines = fills(look());
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line.x).toBeGreaterThanOrEqual(0);
      expect(line.x + line.width).toBeLessThanOrEqual(800);
      expect(line.y).toBeGreaterThanOrEqual(0);
      expect(line.y).toBeLessThanOrEqual(1600);
      expect(isOnDot(line, spot("a"))).toBe(false);
    }
    // At a side of its node that has room for it: beside it and level, or clear over or under it
    const off = lines.map((line) => Math.abs(line.y - spot("a").y));
    const level = off.reduce((sum, by) => sum + by, 0) / off.length;
    expect(level < 0.5 || Math.min(...off) > SIZE).toBe(true);
  },
);

test.each(["plain", "pills"])(
  "a selected node without a word has no name, nor an empty ground (%s)",
  (how) => {
    const { way, mark, look } = written([["a", 0, 0, "   "]]);
    way(how);
    mark("a", "selected");
    expect(look()).toEqual([]);
  },
);

test("of two nodes on one place the second has its name once it is selected", () => {
  const { mark, texts } = written([
    ["a", 100, 0],
    ["b", 100, 0],
  ]);
  expect(texts()).not.toContain("Name b");
  mark("b", "selected");
  expect(texts()).toContain("Name b");
});

test("a selected name makes way for a node that has come to stand beside its own", () => {
  const { mark, look, spot, show } = written([["a", 100, 0]]);
  mark("a", "selected");
  const [before] = fills(look());
  expect(before.x).toBeGreaterThan(spot("a").x);
  const nodes = ["a", "b"].map((id) => ({ id, label: `Name ${id}` }));
  const at = new Map([
    ["a", { x: 100, y: 0 }],
    ["b", { x: 130, y: 0 }],
  ]);
  show({ nodes, edges: [] }, at);
  const own = fills(look()).find(({ text }) => text === "Name a")!;
  expect(isOnDot(own, spot("b"))).toBe(false);
});

test.each([
  ["selected", 1],
  ["spotlit", 0.3],
] as const)(
  "with pills, a %s name has a pill whose border shows so much",
  (state, alpha) => {
    const { way, mark, look } = written([["a", 100, 0]]);
    way("pills");
    mark("a", state);
    const [border] = look().filter(({ does }) => does === "border");
    if (alpha === 1) expect(border.alpha).toBe(1);
    else expect(border.alpha).toBeLessThan(0.5);
  },
);

// Beside, over and under the selected one, from on it to well clear of it
const AROUND = [
  -90, -76, -68, -62, -58, -40, 0, 40, 58, 62, 68, 76, 90,
].flatMap((x) =>
  [-60, -30, -24, -18, -14, 0, 14, 18, 24, 30, 60].map((y) => [x, y]),
);

const boxes = (all: Ink[], how: string) =>
  all.filter(({ does }) => does === (how === "pills" ? "plate" : "fill"));

const overlap = (a: Ink, b: Ink, how: string) => {
  // A plate or a pill is told from its corner, a line of text from its middle
  const top = (ink: Ink) => (how === "pills" ? ink.y : ink.y - ink.height / 2);
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    top(a) < top(b) + b.height &&
    top(b) < top(a) + a.height
  );
};

test.each(["plain", "pills"])(
  "names give way to a selected one that they would lie on, and only to it (%s)",
  (how) => {
    const wrong = AROUND.filter(([x, y]) => {
      const { way, mark, look, texts } = written([
        ["a", 300, 0],
        ["b", 300 + x, y],
      ]);
      way(how);
      mark("a", "selected");
      const [first, ...others] = boxes(look(), how);
      const isThere = texts().includes("Name b");
      document.body.replaceChildren();
      const isFar = Math.abs(x) >= 90 || Math.abs(y) >= 60;
      return others.some((b) => overlap(first, b, how)) || (isFar && !isThere);
    });
    expect(wrong).toEqual([]);
  },
);

test.each(["selected", "spotlit"] as const)(
  "the name of a %s node is written while the nodes are on their way",
  (state) => {
    const { it, mark, show, texts } = written([["a", 100, 0]]);
    it.moved({ arrived: false });
    const nodes = ["a", "b"].map((id) => ({ id, label: `Name ${id}` }));
    const at = new Map([
      ["a", { x: 100, y: 0 }],
      ["b", { x: 500, y: 0 }],
    ]);
    show({ nodes, edges: [] }, at);
    mark("b", state);
    expect(texts()).toContain("Name b");
  },
);

// Two lines of up to 200 px each
const LONG = "a name of some length that takes two lines of the view";

test.each(["plain", "pills"])(
  "a selected name of two lines lies on no other name (%s)",
  (how) => {
    const around = [-200, -150, -100, -60, -54, -52, -50, -40, 0, 60, 150];
    const wrong = around.flatMap((x) =>
      [-30, -22, 0, 22, 30]
        .flatMap((y) => [-1, 1].map((order) => [y, order]))
        .filter(([y, order]) => {
          const long = ["a", 300, 0, LONG] as const;
          const short = ["b", 300 + x, y] as const;
          const { way, mark, look } = written(
            order < 0 ? [[...short], [...long]] : [[...long], [...short]],
          );
          way(how);
          mark("a", "selected");
          const all = boxes(look(), how);
          document.body.replaceChildren();
          return all.some((b, i) =>
            all.slice(i + 1).some((c) => c.y !== b.y && overlap(b, c, how)),
          );
        }),
    );
    expect(wrong).toEqual([]);
  },
);

test("a spotlit name is broken into lines as it is at rest, also after a zoom", () => {
  const nodes: Parameters<typeof written>[0] = [
    ["a", 21, 15, "the kettle northern"],
    ["b", 0, 0, "northern kettle northern"],
    ["c", 12, 15, "the compass compass drum compass kettle"],
  ];
  // Its lines at each zoom in turn, but not where it is not written
  const linesOf = (isSpotlit: boolean) => {
    const { mark, zoomTo, texts } = written(nodes);
    if (isSpotlit) mark("c", "spotlit");
    const seen = [1, 1.7, 3, 8, 20].map((zoom) => {
      zoomTo(zoom);
      return texts().filter((line) => line.includes("compass"));
    });
    document.body.replaceChildren();
    return seen;
  };
  const rest = linesOf(false);
  const spotlit = linesOf(true);
  expect(rest.filter((lines) => lines.length > 0).length).toBeGreaterThan(1);
  rest.forEach((lines, i) => {
    if (lines.length > 0) expect(spotlit[i]).toEqual(lines);
  });
});

// A node just out of view, whose name may reach into it
test.each([
  ["left of the view", -130, 300],
  ["over the view", 300, 640],
  ["below the view", 300, -1030],
])(
  "a selected name keeps its side as its node comes into view from %s",
  (_, x, y) => {
    // Also where another name has the side beside the node, when names are placed
    const others = [1, 2, 3, 4, 5].map((i) => [30 * i - 90, 12, "Name b"]);
    others.push([0, 22, LONG], [0, -22, LONG], [-30, 22, LONG]);
    const sides = others.flatMap(([right, up, label]) => {
      const { way, mark, look, spot, pan } = written([
        ["b", x + Number(right), y + Number(up), String(label)],
        ["a", x, y],
      ]);
      way("off");
      mark("a", "selected");
      const at = () => {
        const [line] = fills(look());
        const node = spot("a");
        return line && `${Math.sign(line.x - node.x)} ${line.y - node.y}`;
      };
      const out = at();
      // To the middle of the view
      pan(400 - spot("a").x, 800 - spot("a").y);
      const within = at();
      document.body.replaceChildren();
      return out && out !== within ? [`${right}: ${out} then ${within}`] : [];
    });
    expect(sides).toEqual([]);
  },
);

// Pill grounds reach beyond their texts: two names that are a few pixels apart would have them on each other
test("with pills, no pill lies on that of a selected name, however near their texts are", () => {
  const wrong = Array.from({ length: 30 }, (_, i) => 236 + i).filter((x) => {
    const { way, mark, look } = written([
      ["a", 300, 0, LONG],
      ["b", x, 22],
    ]);
    way("pills");
    mark("a", "selected");
    const [first, ...rest] = boxes(look(), "pills");
    document.body.replaceChildren();
    return rest.some((other) => overlap(first, other, "pills"));
  });
  expect(wrong).toEqual([]);
});
