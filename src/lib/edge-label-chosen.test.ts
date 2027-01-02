// Which of the chosen edges have their labels written, and where each stands among the nodes: at the writer, on a canvas
// that records (test/label-stage.ts). A box is an obstacle of its own sides.
import { expect, test, vi } from "vitest";
import { recorder, withFonts } from "../../test/label-stage.ts";
import { writeEdges } from "./edge-label.ts";
import { Keys, toGraph } from "./graph.ts";
import { Pen } from "./label-pen.ts";
import { resolveStyles } from "./style.ts";

withFonts();

type Spots = Record<string, [number, number]>;

// Places are in pixels of a view of 800 by 600, in the graph with y growing upwards. Edges are written "a>b:label"
function inkOf(
  spots: Spots,
  edges: string,
  given: {
    hovered?: number;
    chosen?: string[];
    box?: string;
    share?: number;
    asked?: () => void;
    names?: { x: number; y: number; width: number; height: number }[];
  } = {},
) {
  const data = {
    nodes: Object.keys(spots).map((id) => ({ id, label: "" })),
    edges: edges.split(", ").map((text) => {
      const [, source, target, label] = /(\w+)>(\w+):(.*)/.exec(text)!;
      return { source, target, label };
    }),
  };
  const places = new Map(
    Object.entries(spots).map(([id, [x, y]]) => [id, { x, y: -y }]),
  );
  const graph = toGraph(data, resolveStyles(data, {}), places, new Keys());
  if (given.box)
    graph.findNode((key, { node }) => {
      if (node.id !== given.box) return false;
      graph.setNodeAttribute(key, "box", { w: 200, h: 40 } as never);
      return true;
    });
  const element = document.createElement("div");
  element.style.font = "16px Georgia";
  const canvas = document.createElement("canvas");
  element.append(canvas);
  document.body.append(element);
  const { drawn } = recorder(canvas);
  const pen = new Pen(canvas, element);
  pen.begin({ width: 800, height: 600 });
  const sigma = {
    getGraph: () => graph,
    getDimensions: () => ({ width: 800, height: 600 }),
    graphToViewport(place: { x: number; y: number }) {
      given.asked?.();
      return { x: place.x, y: -place.y };
    },
    getNodeState: () => ({}),
    getEdgeState: (key: string) => ({ isHovered: key === `${given.hovered}` }),
  };
  const chosen = given.chosen ?? graph.edges().sort();
  writeEdges(sigma as never, pen, given.share ?? 0.5, chosen, given.names);
  return drawn();
}

const written = (...given: Parameters<typeof inkOf>) =>
  inkOf(...given)
    .filter(({ does }) => does === "fill")
    .map(({ text, x, y, width }) => ({ text, x: x + width / 2, y }));

const texts = (...given: Parameters<typeof written>) =>
  written(...given).map(({ text }) => text);

test.each<[string, [number, number], string[]]>([
  ["in view", [400, 300], ["itself"]],
  ["out of view", [-900, 300], []],
])(
  "a chosen line from a node to itself, whose loop is %s, has its label there or none",
  (_, place, labels) => {
    expect(texts({ a: place }, "a>a:itself")).toEqual(labels);
  },
);

const OUT: Spots = { a: [-500, 100], b: [-500, 500] };

test("a chosen line that is nowhere in view has no label", () => {
  expect(texts(OUT, "a>b:unseen")).toEqual([]);
});

test("the hovered line has its label in view, beside the middle of the line that is not", () => {
  const [label] = written(OUT, "a>b:unseen", { hovered: 0 });
  expect(label.text).toBe("unseen");
  expect(label.x).toBeGreaterThan(0);
  expect(label.y).toBeCloseTo(300, 0);
});

test("the labels of lines on top of each other stand side by side along them", () => {
  const spots: Spots = {
    ...{ a: [100, 300], b: [700, 300] },
    ...{ c: [100, 301], d: [700, 301] },
  };
  const [first, second] = written(spots, "a>b:first, c>d:second");
  // They are 50 and 58 px wide
  expect(Math.abs(first.x - second.x)).toBeGreaterThan(54);
});

test.each<[string, Spots]>([
  [
    "a line of letters apart, one under the other",
    { a: [100, 300], b: [700, 300], c: [100, 340], d: [700, 340] },
  ],
  [
    "side by side",
    { a: [0, 300], b: [200, 300], c: [500, 300], d: [700, 300] },
  ],
])("labels that are %s both stand in the middle of their lines", (_, spots) => {
  const all = written(spots, "a>b:first, c>d:second");
  const middleOf = (from: string, to: string) =>
    (spots[from][0] + spots[to][0]) / 2;
  expect(all.map(({ text }) => text)).toEqual(["first", "second"]);
  expect(all.map(({ x }) => x)).toEqual([
    middleOf("a", "b"),
    middleOf("c", "d"),
  ]);
});

test("a label stays off a box, by the sides that the box has at the moment", () => {
  const spots: Spots = { a: [100, 300], b: [700, 300], box: [400, 300] };
  const [label] = written(spots, "a>b:part of", { box: "box" });
  // Half its size, 100 px wide; the label is 66 px: the nearest place beside it is three tenths along the line
  expect(label.x).toBeCloseTo(280, 6);
});

test("a chosen line that the drawing has no longer does not stop the others", () => {
  const spots: Spots = { a: [100, 300], b: [700, 300] };
  expect(texts(spots, "a>b:still", { chosen: ["7", "0"] })).toEqual(["still"]);
});

/** The grounds of the labels, and how far each is from a place: 0 for one that lies over it */
const grounds = (...given: Parameters<typeof inkOf>) =>
  inkOf(...given)
    .filter(({ does }) => does === "plate")
    .map(({ x, y, width, height }) => ({
      from: ([px, py]: readonly [number, number]) =>
        Math.hypot(
          Math.max(0, x - px, px - x - width),
          Math.max(0, y - py, py - y - height),
        ),
    }));

const along = ([ax, ay]: number[], [bx, by]: number[]) =>
  Array.from(
    { length: 101 },
    (_, i) => [ax + ((bx - ax) * i) / 100, ay + ((by - ay) * i) / 100] as const,
  );

test.each<[string, [number, number]]>([
  ["to the right", [370, 300]],
  ["to the left", [230, 300]],
  ["down", [300, 350]],
  ["up", [300, 250]],
  ["aslant", [350, 350]],
])(
  "the label of a short line that runs %s lies close beside it, and covers nothing of it or of its nodes",
  (_, b) => {
    const a: [number, number] = [300, 300];
    // 66 pixels wide
    const [ground] = grounds({ a, b }, "a>b:part of");
    const far = along(a, b).map(ground.from);
    expect(Math.min(...far)).toBeGreaterThan(0);
    expect(Math.min(...far)).toBeLessThan(12);
  },
);

test.each([0.5, 1, 1.01, 1.5, 2])(
  "the label of a short line covers neither it nor its nodes at a zoom of %d, where these are so much larger",
  (share) => {
    const [a, b]: [number, number][] = [
      [300, 300],
      [380, 300],
    ];
    const [ground] = grounds({ a, b }, "a>b:part of", { share });
    const far = Math.min(...along(a, b).map(ground.from));
    expect(far).toBeGreaterThan(0);
    expect(far).toBeLessThan(10 * share + 8);
    expect(Math.min(ground.from(a), ground.from(b))).toBeGreaterThan(
      10 * share,
    );
  },
);

test("the label of a short line stands at its other side where another line runs through the first", () => {
  const spots: Spots = {
    ...{ a: [150, 180], b: [450, 180] },
    ...{ c: [275, 200], d: [325, 200] },
  };
  const [ground] = grounds(spots, "a>b:, c>d:part of");
  expect(ground.from([300, 180])).toBeGreaterThan(0);
  expect(ground.from([300, 200])).toBeGreaterThan(0);
});

// At this zoom the nodes are 20 pixels wide on each side, and the label stands beyond them
test.each<[string, Spots]>([
  ["leaves one of its nodes aslant", { x: [480, 216] }],
  ["runs along it", { x: [480, 278], y: [200, 278] }],
])("no other line that %s is between a short line and its label", (_, more) => {
  const spots: Spots = { a: [300, 300], b: [380, 300], ...more };
  const other = "y" in more ? "y>x:" : "a>x:";
  const [ground] = grounds(spots, `a>b:part of, ${other}`, { share: 2 });
  expect(ground.from([340, 332])).toBe(0);
});

test.each([50, 60, 80, 100])(
  "of three lines between two nodes %d pixels apart, the one in the middle has its label on itself, not beyond another",
  (long) => {
    const spots: Spots = { a: [300, 300], b: [300 + long, 300] };
    const edges = "a>b:eats, a>b:fears, b>a:hunts";
    const [ground] = grounds(spots, edges, { chosen: ["1"], share: 0.3 });
    expect(ground.from([300 + long / 2, 300])).toBe(0);
  },
);

test("the label of a short line with another on each side stands on its own, as it would be read as theirs beside it", () => {
  const spots: Spots = {
    ...{ a: [150, 180], b: [450, 180], c: [275, 200], d: [325, 200] },
    ...{ e: [150, 220], f: [450, 220] },
  };
  const [ground] = grounds(spots, "a>b:, c>d:part of, e>f:");
  expect(ground.from([300, 200])).toBe(0);
});

test("a line that is seen on both sides of its label has it in its middle, as one of a little more than its width", () => {
  const spots: Spots = { a: [300, 300], b: [430, 300] };
  const [label] = written(spots, "a>b:part of");
  expect([label.x, label.y]).toEqual([365, expect.closeTo(300, 0)]);
});

test.each<[string, [number, number], "x" | "y", number]>([
  ["to the right stands above it", [370, 300], "y", -1],
  ["to the left stands above it", [230, 300], "y", -1],
  ["downhill stands above it", [350, 325], "y", -1],
  ["uphill stands above it", [350, 275], "y", -1],
  ["down stands to its right", [300, 350], "x", 1],
  ["up stands to its right", [300, 250], "x", 1],
])("the label of a short line that runs %s", (_, b, axis, side) => {
  const [label] = written({ a: [300, 300], b }, "a>b:part of");
  const middle = { x: (300 + b[0]) / 2, y: (300 + b[1]) / 2 };
  expect(Math.sign(label[axis] - middle[axis])).toBe(side);
});

test("the label of a line with one end out of view stands on what is seen of it", () => {
  const spots: Spots = { a: [70, 300], b: [-20, 300] };
  const [ground] = grounds(spots, "a>b:part of");
  expect(ground.from([37, 300])).toBe(0);
});

test("a label beside its line stays off a node that stands there", () => {
  const spots: Spots = { a: [300, 300], b: [370, 300], above: [335, 280] };
  const [ground] = grounds(spots, "a>b:part of");
  expect(ground.from([335, 280])).toBeGreaterThan(0);
  expect(ground.from([335, 300])).toBeGreaterThan(0);
});

test("a short line with no room around it has its label all the same", () => {
  const ring = Array.from({ length: 24 }, (_, i) => {
    const [row, place] = [Math.floor(i / 8), i % 8];
    return [`n${i}`, [265 + 20 * place, 270 + 30 * row]];
  });
  const spots = {
    ...{ a: [300, 300], b: [370, 300] },
    ...Object.fromEntries(ring),
  } as Spots;
  expect(texts(spots, "a>b:part of")).toEqual(["part of"]);
});

test.each<[string, [number, number], [number, number], [number, number]]>([
  ["the left", [30, 300], [-370, 700], [37, 316]],
  ["the bottom", [400, 570], [700, 1500], [406, 584]],
])(
  "the label of a line that leaves the view at %s stays at the part that is seen",
  (_, a, b, [x, y]) => {
    const [label] = written({ a, b }, "a>b:part of");
    expect(Math.hypot(label.x - x, label.y - y)).toBeLessThan(12);
  },
);

test("the lines of thousands of edges are not worked out for the label of one", () => {
  const spots: Spots = Object.fromEntries(
    Array.from({ length: 2000 }, (_, i) => [
      `n${i}`,
      [20 * (i % 40), 12 * Math.floor(i / 40)],
    ]),
  );
  const edges = Array.from({ length: 1900 }, (_, i) => `n${i}>n${i + 41}:x`);
  const asked = vi.fn();
  written(spots, edges.join(", "), { chosen: ["500"], asked });
  // Each node once, and what is near
  expect(asked.mock.calls.length).toBeGreaterThan(2000);
  expect(asked.mock.calls.length).toBeLessThan(2500);
});

test("among very many edges the label of a short line stands on it, as a look at all others would take too long", () => {
  const spots: Spots = {
    ...{ a: [150, 180], b: [450, 180] },
    ...{ c: [275, 200], d: [325, 200], far: [700, 500], off: [760, 500] },
  };
  const more = Array.from({ length: 4999 }, (_, i) => `, far>off:${i}`);
  const placeOf = (edges: string) =>
    grounds(spots, edges, { chosen: ["1"] })[0].from([300, 200]);
  const edges = "a>b:, c>d:part of";
  expect(placeOf(edges + more.slice(1).join(""))).toBeGreaterThan(0);
  expect(placeOf(edges + more.join(""))).toBe(0);
});

test("200 chosen lines among 5,000 nodes are read a few times each, not once for each place on them", () => {
  const spots: Spots = Object.fromEntries(
    Array.from({ length: 5000 }, (_, i) => [
      `n${i}`,
      [8 * (i % 100), 12 * Math.floor(i / 100)],
    ]),
  );
  const edges = Array.from({ length: 200 }, (_, i) => `n${i}>n${i + 300}:x`);
  const spy = vi.spyOn(Math, "hypot");
  written(spots, edges.join(", "));
  // Once for each node and line, and a few more for those near by
  expect(spy.mock.calls.length).toBeLessThan(3 * 200 * 5000);
  spy.mockRestore();
});

const AT: [number, number] = [400, 300];

// So large the nodes are drawn: a radius of 10 pixels at 1
test.each([0.3, 0.5, 0.6])(
  "the label of a small loop lies close beyond its tip and covers nothing of its node, at a zoom of %d",
  (share) => {
    const spots: Spots = { a: AT };
    const [ground] = grounds(spots, "a>a:part of", { share });
    const [label] = written(spots, "a>a:part of", { share });
    expect(ground.from(AT)).toBeGreaterThanOrEqual(10 * share);
    expect(ground.from(AT)).toBeLessThan(10 * share + 8);
    expect(label.x - AT[0]).toBeGreaterThan(0);
    expect(label.x - AT[0]).toBeCloseTo(AT[1] - label.y, 0);
  },
);

test("the label of a loop that is large enough stands on its tip", () => {
  const [label] = written({ a: AT }, "a>a:part of", { share: 1 });
  // Four radii from the middle of its node, up and to the right
  const tip = 40 * Math.SQRT1_2;
  expect(label.x - AT[0]).toBeCloseTo(tip, 0);
  expect(AT[1] - label.y).toBeCloseTo(tip, 0);
});

test.each([10, 20, 30])(
  "the label of a small loop keeps off its node among the lines to eight neighbours, turned by %d degrees",
  (turned) => {
    const around = Array.from({ length: 8 }, (_, i) => {
      const turn = ((45 * i + turned) * Math.PI) / 180;
      const at = [AT[0] + 150 * Math.cos(turn), AT[1] + 150 * Math.sin(turn)];
      return [`n${i}`, at] as const;
    });
    const spots = { a: AT, ...Object.fromEntries(around) } as Spots;
    const lines = around.map(([id]) => `, a>${id}:`).join("");
    const [ground] = grounds(spots, `a>a:part of${lines}`, { chosen: ["0"] });
    expect(ground.from(AT)).toBeGreaterThanOrEqual(5);
    expect(ground.from(AT)).toBeLessThan(13);
  },
);

test("the label of a small loop covers no name of a node where another place is free", () => {
  const name = { x: 385, y: 275, width: 30, height: 16 };
  const [ground] = grounds({ a: AT }, "a>a:part of", { names: [name] });
  expect(ground.from(AT)).toBeGreaterThanOrEqual(5);
  for (const at of along([370, 282], [400, 282]))
    expect(ground.from(at)).toBeGreaterThan(0);
});

test.each<[string, [number, number]]>([
  ["upper", [400, 16]],
  ["right", [785, 300]],
])(
  "the label of a small loop at the %s edge of the view is all in view and off its node",
  (_, a) => {
    const [ground] = grounds({ a }, "a>a:part of");
    expect(ground.from(a)).toBeGreaterThanOrEqual(5);
    expect(ground.from(a)).toBeLessThan(13);
    const [label] = written({ a }, "a>a:part of");
    expect(label.x).toBeLessThan(800 - 66 / 2);
    expect(label.y).toBeGreaterThan(8);
  },
);

test("the label of a large loop that the upper edge of the view pushes onto its node stands beside the node", () => {
  const a: [number, number] = [400, 30];
  const [ground] = grounds({ a }, "a>a:regulates", { share: 1 });
  expect(ground.from(a)).toBeGreaterThanOrEqual(10);
});

test("a small loop in the upper right corner of the view, with no room beyond its tip, has its label all the same", () => {
  expect(texts({ a: [785, 16] }, "a>a:part of")).toEqual(["part of"]);
});

test("the label of a small loop stands beside its node where another one is in the way above it", () => {
  const spots: Spots = { a: AT, b: [382, 282] };
  const [ground] = grounds(spots, "a>a:part of");
  expect(ground.from(AT)).toBeGreaterThanOrEqual(5);
  expect(ground.from(spots.b)).toBeGreaterThanOrEqual(5);
});

test("among very many edges the label of a small loop stands on its tip", () => {
  const spots: Spots = { a: AT, far: [700, 500], off: [760, 500] };
  const more = Array.from({ length: 5000 }, (_, i) => `, far>off:${i}`);
  const edges = `a>a:part of${more.join("")}`;
  const [label] = written(spots, edges, { chosen: ["0"] });
  expect(label.x - AT[0]).toBeCloseTo(20 * Math.SQRT1_2, 0);
});

test("the label of a loop covers nothing of its box", () => {
  const given = { box: "a", share: 1 };
  const [ground] = grounds({ a: AT }, "a>a:part of", given);
  for (const at of along([300, 281], [500, 281]))
    expect(ground.from(at)).toBeGreaterThan(0);
});

test("the label of a line between two nodes on one point covers neither", () => {
  const [ground] = grounds({ a: AT, b: AT }, "a>b:part of", { share: 1 });
  expect(ground.from(AT)).toBeGreaterThanOrEqual(10);
  expect(ground.from(AT)).toBeLessThan(18);
});
