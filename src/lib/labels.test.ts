// The labels as they are drawn: which, where, in which order, with which text, colour and outline. The canvas records
// what it is told, and the drawing library is a fake that says where things are. The pixels are for
// site/browser/labels.spec.ts.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { GraphData } from "./data.ts";
import { Keys, toGraph } from "./graph.ts";
import { labels } from "./labels.ts";
import type { Place, Places } from "./layout/place.ts";
import { resolveStyles } from "./style.ts";
import type { GraphNode } from "./types.ts";

const INK = "rgb(1, 2, 3)";
const SURFACE = "rgb(250, 251, 252)";
const SIZE = 10;
// A label stands apart from the direction of the page, by two characters that are not seen
const seen = (text: string) => text.replace(/[\u2068\u2069]/g, "");

interface Ink {
  readonly does: "outline" | "fill" | "plate";
  readonly text: string;
  readonly colour: string;
  readonly font: string;
  /** In CSS pixels: a text's left end and its line, a plate's box */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

// A 2D context that records. A character is half as wide as the font is high, and three times that once a font has
// loaded. It keeps what has been drawn since it was last cleared, as a canvas does
function recorder(canvas: HTMLCanvasElement) {
  let drawn: Ink[] = [];
  let wider = 1;
  let measured = 0;
  const sides = { width: 300, height: 150 };
  const clear = () => {
    drawn = [];
  };
  const fresh = {
    font: "10px sans-serif",
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    textAlign: "start",
    textBaseline: "alphabetic",
    lineJoin: "miter",
    miterLimit: 10,
    direction: "inherit",
    globalAlpha: 1,
  };
  let transform = [1, 0, 0];
  let path: number[] = [];
  const saved: [typeof fresh, number[]][] = [];
  const pixels = () => Number(/([\d.]+)px/.exec(context.font)?.[1]);
  const put = (
    does: Ink["does"],
    text: string,
    colour: string,
    [x, y, width, height]: number[],
  ) => {
    const [scale, dx, dy] = transform;
    const ratio = window.devicePixelRatio;
    drawn.push({
      does,
      text,
      colour,
      font: context.font,
      x: (x * scale + dx) / ratio,
      y: (y * scale + dy) / ratio,
      width: (width * scale) / ratio,
      height: (height * scale) / ratio,
    });
  };
  const sizeOf = (text: string) => {
    const width = text.length * 0.5 * pixels() * wider;
    const half = pixels() / 2;
    return {
      width,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: width,
      actualBoundingBoxAscent: half,
      actualBoundingBoxDescent: half,
      fontBoundingBoxAscent: half,
      fontBoundingBoxDescent: half,
    };
  };
  const written = (text: string, x: number, y: number) => {
    const { width } = sizeOf(text);
    const left = { center: x - width / 2, right: x - width, end: x - width }[
      context.textAlign
    ];
    return [left ?? x, y, width, pixels()];
  };
  const context = {
    ...fresh,
    canvas,
    measureText: (text: string) => {
      measured += 1;
      return sizeOf(seen(text));
    },
    clearRect: clear,
    save: () => {
      const { ...state } = fresh;
      for (const key of Object.keys(fresh) as (keyof typeof fresh)[])
        Object.assign(state, { [key]: context[key] });
      saved.push([state, transform]);
    },
    restore: () => {
      const before = saved.pop();
      if (!before) return;
      Object.assign(context, before[0]);
      transform = before[1];
    },
    setTransform: (scale: number, ...[, , , dx = 0, dy = 0]: number[]) => {
      transform = [scale, dx, dy];
    },
    resetTransform: () => {
      transform = [1, 0, 0];
    },
    scale: (by: number) => {
      transform = [transform[0] * by, transform[1], transform[2]];
    },
    translate: (x: number, y: number) => {
      const [scale, dx, dy] = transform;
      transform = [scale, dx + x * scale, dy + y * scale];
    },
    beginPath: () => {
      path = [];
    },
    closePath: () => undefined,
    rect: (...box: number[]) => {
      path = box;
    },
    roundRect: (...box: number[]) => {
      path = box.slice(0, 4);
    },
    fill: () => put("plate", "", String(context.fillStyle), path),
    fillRect: (...box: number[]) =>
      put("plate", "", String(context.fillStyle), box),
    strokeText: (text: string, x: number, y: number) =>
      put(
        "outline",
        seen(text),
        String(context.strokeStyle),
        written(seen(text), x, y),
      ),
    fillText: (text: string, x: number, y: number) =>
      put(
        "fill",
        seen(text),
        String(context.fillStyle),
        written(seen(text), x, y),
      ),
  };
  // Setting a canvas's side clears it and forgets the context's state
  for (const side of ["width", "height"] as const)
    Object.defineProperty(canvas, side, {
      get: () => sides[side],
      set: (value: number) => {
        sides[side] = value;
        clear();
        Object.assign(context, fresh);
        transform = [1, 0, 0];
      },
    });
  canvas.getContext = (() =>
    context) as unknown as HTMLCanvasElement["getContext"];
  return {
    drawn: () => drawn,
    /** How many texts have been measured since the last look */
    measured: () => {
      const count = measured;
      measured = 0;
      return count;
    },
    loadFont: () => {
      wider = 3;
    },
  };
}

type Mark = "selected" | "spotlit" | "muted" | "isHovered";
const REST = {
  selected: false,
  spotlit: false,
  muted: false,
  isHovered: false,
};

// Three nodes in a column of 20 units: at one pixel to a unit only the hub's label has room, further in all have. A
// fourth is further down. The hub, b, has most of the edges
const COLUMN: GraphData = {
  nodes: ["a", "b", "c", "far"].map((id) => ({ id, label: `Label ${id}` })),
  edges: [
    { source: "a", target: "b", type: "is_a" },
    { source: "c", target: "b", label: "part of" },
    { source: "far", target: "b" },
  ],
};
const PLACES = new Map([
  ["a", { x: 0, y: 0 }],
  ["b", { x: 0, y: 10 }],
  ["c", { x: 0, y: 20 }],
  ["far", { x: 0, y: -60 }],
]);
// Pixels to a unit where the labels of the column have no room, and where they do
const FAR = 1;
const NEAR = 8;

// `full`: pixels to a unit from which nodes are drawn at their full size. The whole graph is seen at 1
function stage(data = COLUMN, places: Places = PLACES, full = 0) {
  const element = document.createElement("div");
  // As the stylesheet has it: the token --skg-label is the element's colour
  element.style.color = INK;
  element.style.backgroundColor = SURFACE;
  element.style.font = "italic 16px Georgia";
  const canvas = document.createElement("canvas");
  element.append(canvas);
  document.body.append(element);
  const { drawn, measured, loadFont } = recorder(canvas);
  const keys = new Keys();
  const styled = (of: GraphData) =>
    resolveStyles(of, { graphStyle: { node: { size: SIZE } } });
  let graph = toGraph(data, styled(data), places, keys);
  let screen = { width: 800, height: 1600 };
  let zoom = FAR;
  // Without room all nodes are drawn at one spot
  let room = 1;
  // Pixels to a unit where the whole graph is seen
  let whole = 1;
  let from: Place = { x: 100, y: 600 };
  const marks = new Map<string, Partial<Record<Mark, boolean>>>();
  let hoveredEdge: string | undefined;
  const redraw = vi.fn();
  // Asked for with each choice
  const closest = vi.fn(() => 1 / 20);
  let share = 1;
  const it = labels(canvas, {
    element,
    sigma: {
      getGraph: () => graph,
      getDimensions: () => screen,
      getCamera: () => ({ ratio: whole / zoom }),
      graphToViewport: ({ x, y }: Place) => ({
        x: from.x + x * zoom * room,
        y: from.y - y * zoom * room,
      }),
      getNodeState: (key: string) => ({ ...REST, ...marks.get(key) }),
      getEdgeState: (key: string) => ({
        muted: false,
        isHovered: key === hoveredEdge,
      }),
      getEdgeDisplayData: () => ({ path: "line", curvature: 0 }),
    },
    closest,
    // As the view answers it: now, or at another ratio of the camera
    share: (ratio = whole / zoom) =>
      full === 0 ? share : Math.min(1, whole / ratio / full),
    hasRoom: () => full === 0,
    redraw,
  });
  const look = () => {
    it.draw();
    return drawn();
  };
  const texts = () =>
    look()
      .filter(({ does }) => does === "fill")
      .map(({ text }) => text);
  const spot = (id: string) => {
    const { x, y } = graph.getNodeAttributes(keys.of(id));
    return { x: from.x + x * zoom, y: from.y - y * zoom };
  };
  it.moved({ arrived: true });
  return {
    it,
    element,
    canvas,
    redraw,
    closest,
    setShare: (now: number) => {
      share = now;
    },
    setFull: (now: number) => {
      full = now;
    },
    setRoom: (now: number) => {
      room = now;
    },
    measured,
    look,
    /** The texts, in the order they are drawn */
    texts,
    /** How a text is written; undefined without it */
    text: (of: string) =>
      look().find(({ does, text }) => does === "fill" && text === of),
    spot,
    zoomTo: (now: number) => {
      zoom = now;
    },
    pan: (x: number, y: number) => {
      from = { x: from.x + x, y: from.y + y };
    },
    resize: (width: number, height: number) => {
      screen = { width, height };
    },
    /** Another window: the whole graph is drawn at another size */
    enlarge: (by: number) => {
      whole *= by;
      zoom *= by;
    },
    mark: (id: string, ...as: Mark[]) =>
      marks.set(
        keys.of(id),
        Object.fromEntries(as.map((mark) => [mark, true])),
      ),
    hoverEdge: (index?: number) => {
      hoveredEdge = index === undefined ? undefined : String(index);
    },
    current: (id?: string) => it.current(id && keys.of(id)),
    show: (now: GraphData, at: Places = places) => {
      graph = toGraph(now, styled(now), at, keys);
      it.changed();
    },
    move: (id: string, to: Place) => graph.mergeNodeAttributes(keys.of(id), to),
    loadFont: () => {
      loadFont();
      document.fonts.dispatchEvent(new Event("loadingdone"));
    },
  };
}

beforeEach(() => {
  // jsdom has no fonts to load
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: Object.assign(new EventTarget(), { ready: Promise.resolve() }),
  });
  vi.stubGlobal("devicePixelRatio", 1);
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "fonts");
  document.body.replaceChildren();
});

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
  mark("c", "isHovered");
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

test("a marked node has its label where none has room, and the other labels stay as they were", () => {
  const { look, mark } = stage();
  const ofOthers = () =>
    look().filter(({ text }) => ["Label b", "Label far"].includes(text));
  const before = ofOthers();
  expect(before).toHaveLength(4);
  mark("a", "isHovered");
  expect(look().map(({ text }) => text)).toContain("Label a");
  expect(ofOthers()).toEqual(before);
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
  mark("hovered", "isHovered");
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
  mark("hovered", "isHovered", "selected", "spotlit");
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
  mark("a", "muted", "isHovered");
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
  move("new", { x: 0, y: 100 });
  it.moved({ arrived: true });
  // Without b between them, a and c still have room for one of theirs
  expect(texts()).toEqual(expect.arrayContaining(["Label b", "Label new"]));
  expect(texts()).toHaveLength(4);
});

const LONG = "A label that is a good deal longer than two hundred pixels are";
test.each([
  ["at rest", [], false, true],
  ["in the spotlight", ["spotlit"], false, true],
  ["hovered", ["isHovered"], false, false],
  ["selected", ["selected"], false, false],
  ["current", [], true, false],
] as const)(
  "a long label %s: whole only where it is hovered, selected or current",
  (_, marks, isCurrent, isCut) => {
    const { look, mark, current } = stage({
      nodes: [{ id: "a", label: LONG }],
      edges: [],
    });
    mark("a", ...marks);
    if (isCurrent) current("a");
    const written = look().filter(({ does }) => does === "fill");
    expect(written).toHaveLength(1);
    const [{ text, width }] = written;
    if (isCut) {
      expect(text).toMatch(/^A label that is .*…$/);
      expect(width).toBeLessThanOrEqual(200);
      expect(width).toBeGreaterThan(170);
    } else expect(text).toBe(LONG);
  },
);

test("another font of the element is what is written with, and measured", () => {
  const { element, texts, text, zoomTo } = stage();
  // The nodes of the column are 50 pixels apart
  zoomTo(5);
  expect(texts()).toHaveLength(4);
  element.style.font = "44px Verdana";
  // Of the column only the hub's has room by now
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
  expect(text("Label b")!.font).toMatch(/44px.*Verdana/);
});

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
  expect(texts().sort()).toEqual(["Label a", "Label far"]);
  show(COLUMN);
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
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

// Forty pairs, far below each other, whose second node is 8 to 27.5 units right of the first and has more edges
const PAIRS = Array.from({ length: 40 }, (_, i) => ({
  ids: [`${i} a`, `${i} b`, `${i} c`],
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
      edges: PAIRS.map(({ ids: [, b, c] }) => ({ source: c, target: b })),
    },
    new Map(
      PAIRS.flatMap(({ ids: [a, b, c], y, apart }) => [
        [a, { x: 0, y }],
        [b, { x: apart, y }],
        [c, { x: -300, y }],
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

test("the end takes away what tells of another font", () => {
  const { it, element } = stage();
  expect(it.sample.isConnected).toBe(true);
  expect(element.contains(it.sample)).toBe(true);
  it.destroy();
  expect(it.sample.isConnected).toBe(false);
});

test("a drawing without any room chooses nothing, and has its labels when there is room again", () => {
  const { texts, closest, setRoom } = stage();
  texts();
  closest.mockClear();
  // As the drawing library has it where a side is as long as the margins around the graph
  setRoom(0);
  texts();
  expect(closest).not.toHaveBeenCalled();
  setRoom(1);
  expect(texts().sort()).toEqual(["Label b", "Label far"]);
});

test("the widths of an earlier graph's labels are not kept", () => {
  const { it, look, measured } = stage();
  look();
  measured();
  it.moved({ arrived: true });
  look();
  expect(measured()).toBeGreaterThan(0);
});

test("where the view may come closer than when the labels were chosen, the rest is chosen anew", () => {
  const { texts, zoomTo, closest } = stage();
  // At which three of the column have no room yet
  closest.mockReturnValue(1);
  expect(texts()).toHaveLength(2);
  zoomTo(NEAR);
  expect(texts()).toHaveLength(2);
  closest.mockReturnValue(1 / 20);
  expect(texts()).toHaveLength(4);
  // Not where it may come less close
  closest.mockReturnValue(1);
  expect(texts()).toHaveLength(4);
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
