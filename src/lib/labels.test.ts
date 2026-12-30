// The labels as they are drawn: which, where, in which order, with which text, colour and outline. The canvas records
// what it is told, and the drawing library is a fake that says where things are (test/label-stage.ts). The pixels are for
// site/browser/labels.spec.ts.
import { expect, test, vi } from "vitest";
import { wordsOf } from "./names/spots.ts";
import type { GraphNode } from "./types.ts";
import {
  COLUMN,
  FAR,
  INK,
  NEAR,
  PLACES,
  SIZE,
  stage,
  SURFACE,
  withFonts,
  type Ink,
} from "../../test/label-stage.ts";

withFonts();

test("the labels that have room show, the hub's before its neighbours', and all where one is close", () => {
  const { texts, zoomTo, pan } = stage();
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
  pan(37, -12);
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
  zoomTo(NEAR);
  expect(texts()).toHaveLength(4);
  zoomTo(FAR);
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
});

test("a label is written once, as a whole, to the right of its node at full size, level with it, in the element's colour and font", () => {
  const { look, spot } = stage();
  const written = look().filter(
    ({ does, text }) => does === "fill" && text === "Label b",
  );
  expect(written).toHaveLength(1);
  const [{ x, y, colour, font }] = written;
  const node = spot("b");
  expect(x).toBeGreaterThanOrEqual(node.x + SIZE);
  expect(x).toBeLessThanOrEqual(node.x + SIZE + 12);
  expect(Math.abs(y - node.y)).toBeLessThanOrEqual(8);
  expect(colour).toBe(INK);
  expect(font).toMatch(/italic.*16px.*Georgia/);
});

test("every label has its outline in the surface's colour under its letters", () => {
  const { look, zoomTo, mark, hoverEdge } = stage();
  zoomTo(NEAR);
  mark("a", "selected");
  mark("c", "pointed");
  hoverEdge(0);
  const drawn = look();
  const written = drawn.filter(({ does }) => does === "fill");
  expect(written).toHaveLength(5);
  for (const label of written) {
    const { text, x, y } = label;
    const under = drawn.filter(
      (it) => it.does === "outline" && it.text === text,
    );
    expect(under).toMatchObject([{ x, y, colour: SURFACE }]);
    expect(drawn.indexOf(under[0])).toBeLessThan(drawn.indexOf(label));
  }
});

test("a marked node has its label where none has room; a name that it would lie on gives way, the others stay", () => {
  const { look, mark } = stage();
  const of = (label: string) => look().filter(({ text }) => text === label);
  const before = of("Label far");
  expect(before).toHaveLength(2);
  expect(of("Label b")).toHaveLength(2);
  mark("a", "pointed");
  expect(of("Label a")).not.toEqual([]);
  // Its row is ten pixels from that of b
  expect(of("Label b")).toEqual([]);
  expect(of("Label far")).toEqual(before);
});

test("marked labels lie over the others: selected, spotlit, current, and the hovered one on top", () => {
  const nodes: GraphNode[] = [
    "hovered",
    "current",
    "spotlit",
    "selected",
    "plain",
  ].map((id) => ({ id, label: id }));
  const places = new Map(nodes.map(({ id }, y) => [id, { x: 0, y }]));
  const { texts, mark, current } = stage({ nodes, edges: [] }, places);
  // The plain one first in the choice's order: it has no edges, so it would be last in the data
  mark("hovered", "pointed");
  mark("spotlit", "spotlit");
  mark("selected", "selected");
  current("current");
  expect(texts().slice(-4)).toEqual([
    "selected",
    "spotlit",
    "current",
    "hovered",
  ]);
  // As what is highest of what it is, and once
  mark("hovered", "pointed", "selected", "spotlit");
  current("hovered");
  mark("current");
  expect(texts().slice(-3)).toEqual(["selected", "spotlit", "hovered"]);
  expect(texts().filter((text) => text === "hovered")).toHaveLength(1);
});

test("a marked label lies on a plate in the surface's colour that covers what is under it; the others have none", () => {
  const { look, mark } = stage();
  expect(look().filter(({ does }) => does === "plate")).toEqual([]);
  mark("a", "selected");
  const drawn = look();
  const plates = drawn.filter(({ does }) => does === "plate");
  expect(plates).toHaveLength(1);
  const [plate] = plates;
  expect(plate.colour).toBe(SURFACE);
  const label = drawn.find(
    ({ does, text }) => does === "fill" && text === "Label a",
  )!;
  expect(plate.x).toBeLessThanOrEqual(label.x);
  expect(plate.x + plate.width).toBeGreaterThanOrEqual(label.x + label.width);
  expect(plate.y).toBeLessThan(label.y);
  expect(plate.y + plate.height).toBeGreaterThan(label.y);
  const order = drawn.map(({ does, text }) => `${does} ${text}`);
  expect(order.slice(-3)).toEqual([
    "plate ",
    "outline Label a",
    "fill Label a",
  ]);
});

test("a muted node has no label, unless it is marked", () => {
  const { texts, zoomTo, mark, current } = stage();
  zoomTo(NEAR);
  mark("a", "muted");
  mark("b", "muted");
  expect(texts().sort()).toEqual(["Label c", "Label far"]);
  mark("a", "muted", "pointed");
  current("b");
  expect(texts().slice(-2)).toEqual(["Label b", "Label a"]);
});

test("the keyboard's current node has its label until there is none", () => {
  const { texts, current } = stage();
  current("a");
  expect(texts().at(-1)).toBe("Label a");
  current("c");
  expect(texts().at(-1)).toBe("Label c");
  expect(texts()).not.toContain("Label a");
  current(undefined);
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
});

test("only the hovered edge has its label or type, in the middle between its nodes", () => {
  const { texts, text, spot, zoomTo, hoverEdge, move } = stage();
  move("c", { x: 12, y: 20 });
  zoomTo(NEAR);
  expect(texts()).toHaveLength(4);
  hoverEdge(1);
  expect(texts()).toHaveLength(5);
  const { x, y, width } = text("part of")!;
  const [b, c] = [spot("b"), spot("c")];
  expect(x + width / 2).toBeCloseTo((b.x + c.x) / 2, 0);
  expect(Math.abs(y - (b.y + c.y) / 2)).toBeLessThanOrEqual(8);
  hoverEdge(0);
  expect(texts()).toContain("is_a");
  expect(texts()).not.toContain("part of");
  // Without a label and a type it has nothing to say
  hoverEdge(2);
  expect(texts()).toHaveLength(4);
  hoverEdge();
  expect(texts()).toHaveLength(4);
});

test("while a force graph settles only marked labels are drawn, and at the end those that have room", () => {
  const { it, texts, mark, move } = stage();
  expect(texts()).toHaveLength(2);
  it.moved({ arrived: false, settling: true });
  expect(texts()).toEqual([]);
  mark("a", "selected");
  expect(texts()).toEqual(["Label a"]);
  mark("a");
  // Where they are at the end the column has room
  move("a", { x: 0, y: -200 });
  move("c", { x: 0, y: 100 });
  it.moved({ arrived: true });
  expect(texts()).toHaveLength(4);
});

test("while a graph that has grown glides, the earlier labels go with their nodes; what has room at the end shows then", () => {
  const { it, texts, text, spot, show, move } = stage();
  const more = {
    nodes: [...COLUMN.nodes, { id: "new", label: "Label new" }],
    edges: COLUMN.edges,
  };
  const start = new Map([...PLACES, ["new", { x: 0, y: 10 }]]);
  expect(texts()).toHaveLength(2);
  it.moved({ arrived: false });
  show(more, start);
  move("b", { x: 50, y: 40 });
  // Where it would have room by now
  move("new", { x: 0, y: 200 });
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
  expect(text("Label b")!.x - spot("b").x).toBeCloseTo(
    text("Label far")!.x - spot("far").x,
    5,
  );
  move("b", { x: 0, y: 200 });
  move("c", { x: 0, y: 10 });
  move("new", { x: 0, y: 100 });
  it.moved({ arrived: true });
  // Without b between them, a and c still have room for one of theirs
  expect(texts()).toEqual(expect.arrayContaining(["Label b", "Label new"]));
  expect(texts().filter((text) => /Label [ac]$/.test(text))).toHaveLength(1);
  expect(texts()).toHaveLength(4);
});

const LONG = "A label that is a good deal longer than two hundred pixels are";
const writtenOf = ({ look }: ReturnType<typeof stage>) =>
  look().filter(({ does }) => does === "fill");

// Nodes without a label right of the first, and over and under what its label would be on a second line: it has room
// cut, on one line, and not in full
const BLOCKED = {
  nodes: [
    { id: "a", label: LONG },
    ...["right", "over", "under"].map((id) => ({ id, label: "" })),
  ],
  edges: [],
};
const BESIDE = new Map([
  ["a", { x: 0, y: 0 }],
  ["right", { x: 240, y: 0 }],
  ["over", { x: 100, y: 25 }],
  ["under", { x: 100, y: -25 }],
]);

test.each([
  ["at rest", []],
  ["in the spotlight", ["spotlit"]],
] as const)("a long label %s is cut, on the one line it has", (_, marks) => {
  const drawn = stage(BLOCKED, BESIDE);
  drawn.mark("a", ...marks);
  const written = writtenOf(drawn);
  expect(written).toHaveLength(1);
  const [{ text, width }] = written;
  expect(text).toMatch(/^A label that is .*…$/);
  expect(width).toBeLessThanOrEqual(200);
  expect(width).toBeGreaterThan(170);
});

test.each([
  ["hovered", ["pointed"], false],
  ["selected", ["selected"], false],
  ["current", [], true],
] as const)(
  "a long label %s is whole, on as many lines as it needs",
  (_, marks, isCurrent) => {
    const drawn = stage(BLOCKED, BESIDE);
    drawn.mark("a", ...marks);
    if (isCurrent) drawn.current("a");
    const written = writtenOf(drawn);
    expect(written.length).toBeGreaterThan(1);
    expect(written.map(({ text }) => text).join(" ")).toBe(LONG);
  },
);

test("another font of the element is what is written with, and measured", () => {
  const { element, texts, text, zoomTo } = stage();
  // The nodes of the column are 40 pixels apart
  zoomTo(4);
  expect(texts()).toHaveLength(4);
  element.style.font = "44px Verdana";
  // Of the column only the hub's has room by now
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
  expect(text("Label b")!.font).toMatch(/44px.*Verdana/);
});

// A canvas in the page goes by both, though the font has the same name
test.each<[string, (element: HTMLElement) => void]>([
  ["language", (element) => element.setAttribute("lang", "ja")],
  ["language of the whole page", () => (document.documentElement.lang = "ja")],
  ["spacing", (element) => (element.style.letterSpacing = "1px")],
])(
  "with another %s the names are measured again, and only once",
  (_, change) => {
    const { element, look, measured } = stage();
    look();
    measured();
    change(element);
    look();
    expect(measured()).toBeGreaterThan(0);
    look();
    expect(measured()).toBe(0);
    document.documentElement.removeAttribute("lang");
  },
);

test("a web font that has loaded has the labels measured and drawn again", () => {
  const nodes = ["a", "b"].map((id) => ({ id, label: `Label ${id}` }));
  // The label is 56 px wide at first, and 168 then. That of b would lie over a too
  const places = new Map([
    ["a", { x: 150, y: 0 }],
    ["b", { x: 0, y: 0 }],
  ]);
  const { texts, redraw, loadFont } = stage({ nodes, edges: [] }, places);
  expect(texts()).toHaveLength(2);
  redraw.mockClear();
  loadFont();
  expect(redraw).toHaveBeenCalled();
  expect(texts()).toEqual(["Label a"]);
});

test("on a screen with more pixels the canvas has as many, and the labels stay where they are", () => {
  const { canvas, look, resize } = stage();
  const before = look();
  expect([canvas.width, canvas.height]).toEqual([800, 1600]);
  vi.stubGlobal("devicePixelRatio", 2);
  expect(look()).toEqual(before);
  expect([canvas.width, canvas.height]).toEqual([1600, 3200]);
  resize(500, 900);
  expect(look()).toEqual(before);
  expect([canvas.width, canvas.height]).toEqual([1000, 1800]);
});

test("a hidden node's label is gone, and leaves its room to another", () => {
  const { texts, show } = stage();
  show({
    nodes: COLUMN.nodes.filter(({ id }) => id !== "b"),
    edges: [],
  });
  // Twenty pixels apart, a and c have room for names of 19
  expect(texts().sort()).toEqual(["Label a", "Label c", "Label far"]);
});

test("another surface and another label colour are those of the next picture", () => {
  const { element, look, mark } = stage();
  mark("a", "selected");
  look();
  element.style.color = "rgb(9, 9, 9)";
  element.style.backgroundColor = "rgb(7, 7, 7)";
  const colours = (does: Ink["does"]) => [
    ...new Set(
      look()
        .filter((it) => it.does === does)
        .map(({ colour }) => colour),
    ),
  ];
  expect(colours("fill")).toEqual(["rgb(9, 9, 9)"]);
  expect(colours("outline")).toEqual(["rgb(7, 7, 7)"]);
  expect(colours("plate")).toEqual(["rgb(7, 7, 7)"]);
});

test("the choice is made once for all that moves only the view, and again for other labels", () => {
  const { look, measured, zoomTo, pan, show } = stage();
  look();
  expect(measured()).toBeGreaterThan(0);
  zoomTo(NEAR);
  look();
  pan(5, 5);
  look();
  expect(measured()).toBe(0);
  show({
    ...COLUMN,
    nodes: COLUMN.nodes.map((node) => ({ ...node, label: `${node.label}!` })),
  });
  expect(look().map(({ text }) => text)).toContain("Label b!");
});

test("a font that loads after the end draws nothing", () => {
  const { it, redraw, loadFont } = stage();
  it.destroy();
  redraw.mockClear();
  loadFont();
  expect(redraw).not.toHaveBeenCalled();
});

test("in a much smaller window the labels are chosen anew: some have room when the whole graph is seen", () => {
  const { texts, enlarge } = stage();
  expect(texts()).toHaveLength(2);
  enlarge(1 / 10);
  expect(texts()).toEqual(["Label b"]);
});

// Forty pairs, far below each other, whose second node is 8 to 27.5 units right of the first. No edges: a line along a
// row would be under its names too
const PAIRS = Array.from({ length: 40 }, (_, i) => ({
  ids: [`${i} a`, `${i} b`],
  y: -400 * i,
  apart: 8 + i / 2,
}));
// Where the second ones have no label, those of the first have only the nodes in their way
function paired(full: number, isLabelled: boolean) {
  const drawn = stage(
    {
      nodes: PAIRS.flatMap(({ ids }) =>
        ids.map((id) => ({
          id,
          label: isLabelled || !id.endsWith("b") ? id : "",
        })),
      ),
      edges: [],
    },
    new Map(
      PAIRS.flatMap(({ ids: [a, b], y, apart }) => [
        [a, { x: 0, y }],
        [b, { x: apart, y }],
      ]),
    ),
    full,
  );
  // All are in view, also from close by
  drawn.resize(10_000, 400_000);
  return drawn;
}

// What of the labels of the first nodes lies over the second ones at a zoom, as they are drawn, and which there are
function firsts({ look, spot, zoomTo }: ReturnType<typeof stage>, now: number) {
  zoomTo(now);
  const written = look().filter(
    ({ does, text }) => does === "fill" && text.endsWith(" a"),
  );
  return written.map(({ text, x, width }) => {
    const second = spot(text.replace("a", "b")).x;
    return {
      text,
      covers: x < second + SIZE - 1e-6 && second - SIZE + 1e-6 < x + width,
    };
  });
}
const covering = (stood: ReturnType<typeof firsts>, now: number) =>
  stood.filter(({ covers }) => covers).map(({ text }) => `${text} at ${now}`);
// From a quarter of the whole to the closest view, by 2 % each time
const ZOOMS = Array.from({ length: 222 }, (_, i) => 1.02 ** i / 4);

test("in a graph that has room when whole no label is written over a node of full size, at any zoom", () => {
  const drawn = paired(0, false);
  expect(
    ZOOMS.flatMap((now) => covering(firsts(drawn, now), now)).slice(0, 3),
  ).toEqual([]);
  // Close enough each has its label
  expect(firsts(drawn, 20)).toHaveLength(PAIRS.length);
});

test("in a crowd no label that begins to show where nodes have their full size is written over one", () => {
  const full = 3;
  const drawn = paired(full, true);
  const early = new Set(
    ZOOMS.filter((now) => now < full).flatMap((now) =>
      firsts(drawn, now).map(({ text }) => text),
    ),
  );
  // Some wait until there is room
  expect(early.size).toBeLessThan(PAIRS.length);
  expect(
    ZOOMS.filter((now) => now >= full)
      .flatMap((now) =>
        covering(
          firsts(drawn, now).filter(({ text }) => !early.has(text)),
          now,
        ),
      )
      .slice(0, 3),
  ).toEqual([]);
  expect(firsts(drawn, 20)).toHaveLength(PAIRS.length);
});

test("the labels that room is made for are those that are drawn then", () => {
  const { it, texts, move } = stage();
  const before = texts();
  move("a", { x: 0, y: 400 });
  // It is not told of
  expect(texts()).toEqual(before);
  const ends = it.ends(FAR).filter(({ from }) => from <= FAR);
  expect(ends.length).toBeGreaterThan(before.length);
  expect(texts()).toHaveLength(ends.length);
});

test("labels that were chosen before the graph had its box are chosen anew where its nodes have their size from another zoom on", () => {
  // At first its nodes seem to have their size only from close by, where labels may lie over them until then
  const drawn = paired(20, true);
  drawn.texts();
  drawn.setFull(3);
  // As the view asks when it gives the graph its box
  drawn.it.ends(FAR);
  const wanted = paired(3, true);
  const seen = (it: typeof drawn) =>
    ZOOMS.map((now) => firsts(it, now).map(({ text }) => text));
  expect(seen(drawn)).toEqual(seen(wanted));
  expect(seen(wanted)).not.toEqual(seen(paired(20, true)));
});

test("a graph that is drawn a little larger keeps its choice", () => {
  const { texts, enlarge, move } = stage();
  texts();
  // Would give the others room if the labels were chosen now
  move("b", { x: 0, y: 500 });
  enlarge(1.1);
  expect(texts()).not.toContain("Label a");
  enlarge(1.3);
  expect(texts()).toContain("Label a");
});

test("the label of a hovered loop is at its tip, beside the node", () => {
  const data = {
    nodes: COLUMN.nodes,
    edges: [{ source: "a", target: "a", type: "loop" }],
  };
  const { text, spot, hoverEdge } = stage(data);
  hoverEdge(0);
  const { x, y, width } = text("loop")!;
  const node = spot("a");
  expect(x + width / 2 - node.x).toBeCloseTo(node.y - y, 5);
  expect(node.y - y).toBeGreaterThan(2 * SIZE);
});

test("the label of a hovered loop whose tip is out of view stands beside the node still, not on it", () => {
  const { text, spot, hoverEdge } = stage(
    {
      nodes: COLUMN.nodes,
      edges: [{ source: "a", target: "a", type: "loop" }],
    },
    // At the upper edge of the view
    new Map([...PLACES, ["a", { x: 0, y: 590 }]]),
  );
  hoverEdge(0);
  const { x, width } = text("loop")!;
  expect(spot("a").y).toBeLessThan(2 * SIZE);
  expect(x + width / 2 - spot("a").x).toBeGreaterThan(SIZE);
});

test("the graph is drawn again when the labels or their ground take another colour", () => {
  const { it, redraw } = stage();
  redraw.mockClear();
  it.sample.dispatchEvent(new Event("transitionrun"));
  expect(redraw).toHaveBeenCalledTimes(1);
});

test("the end takes away what tells of another font", () => {
  const { it, element } = stage();
  expect(it.sample.isConnected).toBe(true);
  expect(element.contains(it.sample)).toBe(true);
  it.destroy();
  expect(it.sample.isConnected).toBe(false);
});

test("after the end no picture is asked for, though the browser still tells of a colour that has changed before", () => {
  const { it, redraw } = stage();
  it.destroy();
  redraw.mockClear();
  it.sample.dispatchEvent(new Event("transitionrun"));
  expect(redraw).not.toHaveBeenCalled();
});

test("a drawing without any room chooses nothing, and has its labels when there is room again", () => {
  const { it, texts, measured, setRoom } = stage();
  texts();
  // So that a choice would have to measure the names again
  it.moved({ arrived: true });
  measured();
  // As the drawing library has it where a side is as long as the margins around the graph
  setRoom(0);
  texts();
  expect(measured()).toBe(0);
  setRoom(1);
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
});

test("what a layout has measured of the names is not measured again for its graph, but for the next one", () => {
  const { it, look, measured } = stage();
  // Of the names, and of the words between which they may be broken
  const layOut = () => {
    const { width } = it.ruler();
    for (const { label } of COLUMN.nodes)
      [label, ...wordsOf(label)].forEach(width);
    measured();
  };
  const again = () => {
    it.moved({ arrived: true });
    look();
    return measured();
  };
  expect(again()).toBeGreaterThan(0);
  layOut();
  expect(again()).toBe(0);
  expect(again()).toBeGreaterThan(0);
});

test("the widths of an earlier graph's labels are not kept", () => {
  const { it, look, measured } = stage();
  look();
  measured();
  it.moved({ arrived: true });
  it.moved({ arrived: true });
  look();
  expect(measured()).toBeGreaterThan(0);
});

test("the label of a loop goes with the size its node is drawn at in its state", () => {
  const data = {
    nodes: COLUMN.nodes,
    edges: [{ source: "a", target: "a", type: "loop" }],
  };
  const { text, spot, hoverEdge, setShare, mark } = stage(data);
  setShare(0.3);
  hoverEdge(0);
  const above = () => spot("a").y - text("loop")!.y;
  const small = above();
  mark("a", "selected");
  expect(above()).toBeGreaterThan(2 * small);
});

test("other colours alone leave the choice as it is; other sizes or labels do not", () => {
  const { it, texts, move } = stage();
  expect(texts()).not.toContain("Label a");
  // Would give the first of the column room if the labels were chosen now
  move("b", { x: 0, y: 500 });
  it.restyled(false);
  expect(texts()).not.toContain("Label a");
  it.restyled(true);
  expect(texts()).toContain("Label a");
});
