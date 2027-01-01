// Which line is pointed at, over a fake of the drawing library in which a line's key is its place in the data.
// Of nodes: pointing.test.ts.
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LONG } from "../../test/pointing-stage.ts";
import { linePointing } from "./pointing-lines.js";
import type { GraphEdge } from "./types.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const edge = (target: string): GraphEdge => ({ source: "a", target });

function library(edges: GraphEdge[]) {
  const [sigma, camera, mouse, fingers] = [1, 2, 3, 4].map(
    () => new EventEmitter(),
  );
  let drawn = edges;
  const hovered = new Set<string>();
  const keys = () => drawn.map((_, i) => String(i));
  return Object.assign(sigma, {
    getGraph: () => ({
      hasEdge: (key: string) => keys().includes(key),
      getEdgeAttribute: (key: string) => drawn[Number(key)],
      findEdge: (is: (key: string) => boolean) => keys().find(is),
    }),
    getCamera: () => Object.assign(camera, { isAnimating: () => false }),
    getMouseCaptor: () => mouse,
    getTouchCaptor: () => fingers,
    getContainer: () => new EventTarget(),
    setEdgeState(key: string, { isHovered }: { isHovered?: boolean }) {
      if (isHovered) hovered.add(key);
      else if (isHovered === false) hovered.delete(key);
    },
    draw: (next: GraphEdge[]) => void (drawn = next),
    /** The keys of the lines that look hovered */
    hovered,
    move: () => void mouse.emit("mousemove", { x: 1, y: 1 }),
    // As the library does: it marks the line that it tells of
    over: (key: string) => {
      hovered.add(key);
      sigma.emit("enterEdge", { edge: key, event: { x: 0, y: 0 } });
    },
    off: (key: string) => {
      hovered.delete(key);
      sigma.emit("leaveEdge", { edge: key });
    },
    touch: () => void fingers.emit("touchdown"),
  });
}

function stage(edges: GraphEdge[], isRunning = false) {
  const sigma = library(edges);
  const lines = linePointing(
    sigma as unknown as Parameters<typeof linePointing>[0],
    isRunning,
    edges,
  );
  const heard: (string | undefined)[] = [];
  lines.hear((line) => void heard.push(line?.target));
  vi.advanceTimersByTime(LONG);
  // The mouse is in the drawing
  sigma.move();
  return {
    ...{ sigma, lines },
    told: async (later = 0) => {
      await vi.advanceTimersByTimeAsync(later);
      return heard.splice(0);
    },
    draw: (next: GraphEdge[]) => {
      sigma.draw(next);
      lines.shown(false, next);
    },
  };
}

test("while the nodes are on their way a line that passes under the pointer is not told; once they have arrived, the one there is", async () => {
  const { sigma, lines, told } = stage([edge("b")], true);
  // Some pictures after the mouse has moved the nodes bring a line under it
  for (let i = 0; i < 5; i += 1) sigma.emit("afterRender");
  sigma.over("0");
  expect(await told(LONG)).toEqual([]);
  lines.moved(false);
  expect(await told(LONG)).toEqual(["b"]);
});

test("a line that the pointer leaves and comes back to at once is told once", async () => {
  const { sigma, told } = stage([edge("b")]);
  sigma.over("0");
  expect(await told()).toEqual(["b"]);
  sigma.off("0");
  sigma.over("0");
  expect(await told()).toEqual([]);
});

test("a graph that is drawn anew before any line was pointed at tells nothing", async () => {
  const { draw, told } = stage([edge("b")]);
  draw([edge("c")]);
  expect(await told(LONG)).toEqual([]);
});

test("the pointed line keeps the look where it stands by now, also the second of two that are alike", () => {
  const { sigma, draw } = stage([edge("b"), edge("b")]);
  sigma.over("1");
  draw([edge("b"), edge("b")]);
  expect([...sigma.hovered]).toEqual(["1"]);
  draw([edge("c"), edge("d"), edge("b")]);
  expect([...sigma.hovered]).toEqual(["2"]);
});

test("a line that is taken away and given again does not look hovered before the library finds it", () => {
  const { sigma, draw } = stage([edge("b")]);
  sigma.over("0");
  draw([]);
  sigma.hovered.clear();
  // In another place than before
  draw([edge("c"), edge("b")]);
  expect([...sigma.hovered]).toEqual([]);
});

test("a finger that touches the drawing ends the look of the line, also where the line stands after a change", async () => {
  const { sigma, draw, told } = stage([edge("b")]);
  sigma.over("0");
  expect(await told()).toEqual(["b"]);
  sigma.touch();
  expect([...sigma.hovered]).toEqual([]);
  expect(await told()).toEqual([undefined]);
  draw([edge("c"), edge("b")]);
  expect([...sigma.hovered]).toEqual([]);
});

type Coloured = GraphEdge & { readonly colour: string; readonly seen?: number };

const coloured = (colour: string): Coloured => ({ ...edge("b"), colour });

// What the application hears of a line that stands for the first of some edges that are alike
function shared(edges: Coloured[]) {
  const { sigma, lines, told, draw } = stage(edges);
  const heard: string[] = [];
  const hear = (answer: (line: Coloured) => void = () => undefined) =>
    lines.hear((line) => {
      heard.push((line as Coloured | undefined)?.colour ?? "none");
      // One that answers itself for ever would end no test
      if (line && heard.length < 20) answer(line as Coloured);
    });
  const point = async () => {
    sigma.over("0");
    await told(LONG);
  };
  const given = async (now: Coloured[]) => {
    draw(now);
    await told(LONG);
  };
  return { heard, hear, point, given, draw };
}

test("where a line stands for another edge than before, as its first one is hidden or there again, that is told without a move of the pointer", async () => {
  const [red, blue] = [coloured("red"), coloured("blue")];
  const { heard, hear, point, given } = shared([red, blue]);
  hear();
  await point();
  await given([blue]);
  expect(heard).toEqual(["red", "blue"]);
  await given([red, blue]);
  expect(heard).toEqual(["red", "blue", "red"]);
});

test("that is told too where the data had come anew in between", async () => {
  const both = () => [coloured("red"), coloured("blue")];
  const { heard, hear, point, given } = shared(both());
  hear();
  await point();
  const [red, blue] = both();
  await given([red, blue]);
  expect(heard).toEqual(["red"]);
  await given([blue]);
  expect(heard).toEqual(["red", "blue"]);
});

test("that is told too where the edges were put in another order in between", async () => {
  const [red, blue] = [coloured("red"), coloured("blue")];
  const { heard, hear, point, given } = shared([red, blue]);
  hear();
  await point();
  await given([blue, red]);
  await given([blue]);
  expect(heard).toEqual(["red", "blue"]);
});

const ANSWERS: [string, (line: Coloured, all: Coloured[]) => Coloured[]][] = [
  [
    "a field of the edge",
    (line, all) =>
      all.map((one) =>
        one === line ? { ...one, seen: (one.seen ?? 0) + 1 } : one,
      ),
  ],
  ["all edges, as other objects", (_, all) => all.map((one) => ({ ...one }))],
  [
    "the order of the edges",
    (line, all) => [...all.filter((one) => one !== line), line],
  ],
  [
    "a field of the edge and its place in the order",
    (line, all) => [...all.filter((one) => one !== line), { ...line, seen: 1 }],
  ],
];

test.each(ANSWERS)(
  "an application that changes %s for what it hears is told once, and comes to rest",
  async (_, answer) => {
    let all = [coloured("red"), coloured("blue")];
    const { heard, hear, point, draw } = shared(all);
    hear((line) => draw((all = answer(line, all))));
    await point();
    expect(heard).toEqual(["red"]);
  },
);
