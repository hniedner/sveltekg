// What labels-singled.test.ts says of names that are singled out, over many small made-up scenes.
import { expect, test } from "vitest";
import { random } from "../../test/graphs.ts";
import { stage, withFonts, type Ink } from "../../test/label-stage.ts";

withFonts();

const WORDS = "amber kettle of the northern lantern compass drum".split(" ");

function scene(seed: number) {
  const next = random(seed);
  const upTo = (most: number) => Math.floor(next() * (most + 1));
  const count = 2 + upTo(3);
  const nodes = Array.from(
    { length: count },
    (_, i) =>
      [
        `n${i}`,
        upTo(30) * 10 - 150,
        upTo(16) * 5 - 40,
        Array.from(
          { length: 1 + upTo(seed % 2 ? 7 : 2) },
          () => WORDS[upTo(7)],
        ).join(" ") + ` ${i}`,
      ] as const,
  );
  return { nodes, one: upTo(count - 1), upTo };
}
function written(nodes: ReturnType<typeof scene>["nodes"]) {
  const data = {
    nodes: nodes.map(([id, , , label]) => ({ id, label })),
    edges: [],
  };
  const all = stage(data, new Map(nodes.map(([id, x, y]) => [id, { x, y }])));
  all.it.moved({
    arrived: true,
    naming: {
      order: nodes.map(([id]) => id),
      ranks: new Map(),
      parents: new Map(),
    },
  });
  return all;
}
const own = (all: Ink[], i: number) => {
  const fills = all.filter((f) => f.does === "fill");
  let start = 0;
  for (let k = 0; k < fills.length; k += 1) {
    if (fills[k].text.endsWith(` ${i}`) || fills[k].text === `${i}`)
      return fills.slice(start, k + 1);
    if (/ \d$|^\d$|…$/.test(fills[k].text)) start = k + 1;
  }
  return [];
};
const hit = (a: Ink, b: Ink, pills: boolean) => {
  const top = (i: Ink) => (pills ? i.y : i.y - i.height / 2);
  return (
    a.x < b.x + b.width - 0.5 &&
    b.x < a.x + a.width - 0.5 &&
    top(a) < top(b) + b.height - 2 &&
    top(b) < top(a) + a.height - 2
  );
};
function liesOnAnother(seed: number): boolean {
  const { nodes, one, upTo } = scene(seed);
  const all = written(nodes);
  const pills = seed % 3 === 0;
  if (pills) all.way("pills");
  all.mark(nodes[one][0], "selected");
  all.zoomTo([1, 1, 2][upTo(2)]);
  const boxes = all.look().filter((f) => f.does === (pills ? "plate" : "fill"));
  // Of pills the singled one is written last
  const mine = pills ? boxes.slice(-1) : own(boxes, one);
  return boxes.some(
    (b) => !mine.includes(b) && mine.some((m) => hit(m, b, pills)),
  );
}

function changesSide(seed: number): boolean {
  const { nodes, one, upTo } = scene(seed);
  const [id] = nodes[one];
  const edge = upTo(3);
  const all = written(nodes);
  all.way(["off", "off", "plain", "pills"][upTo(3)]);
  // Left, right, above and below of the view, where it is 800 by 1600 px
  const near = 30 + upTo(1) * 100;
  const [x, y] = [
    [-near, 800],
    [800 + near, 800],
    [400, -4],
    [400, 1604],
  ][edge];
  const panTo = (toX: number, toY: number) => {
    const node = all.spot(id);
    all.pan(toX - node.x, toY - node.y);
  };
  all.look();
  panTo(x, y);
  all.mark(id, "selected");
  const at = () => {
    const [line] = own(all.look(), one);
    const node = all.spot(id);
    return (
      line &&
      `${Math.sign(Math.round(line.x - node.x))} ${Math.round(line.y - node.y)}`
    );
  };
  const out = at();
  panTo(400, 800);
  return out !== undefined && out !== at();
}

// Where a name stands: right or left of its node or neither, and how high the middle of its lines is
function standOf(lines: Ink[], node: { x: number; y: number }) {
  const [{ x, width }] = lines;
  const aside = x > node.x ? "right" : x + width < node.x ? "left" : "middle";
  const height = lines.reduce((sum, { y }) => sum + y - node.y, 0);
  return `${aside} ${Math.round(height / lines.length)}`;
}

function isOtherThanAtRest(seed: number): boolean {
  const { nodes, one } = scene(seed);
  const [id] = nodes[one];
  const run = (marked: boolean) => {
    const all = written(nodes);
    if (marked) all.mark(id, "spotlit");
    const seen = [0.7, 1, 1.4, 2, 3, 5, 9].map((z) => {
      all.zoomTo(z);
      const lines = own(all.look(), one);
      return {
        stand: lines.length > 0 ? standOf(lines, all.spot(id)) : undefined,
        text: lines.map((f) => f.text).join("|"),
      };
    });
    document.body.replaceChildren();
    return seen;
  };
  const [rest, spotlit] = [run(false), run(true)];
  return rest.some(
    ({ stand, text }, i) =>
      stand !== undefined &&
      stand === spotlit[i].stand &&
      text !== spotlit[i].text,
  );
}

const scenes = (count: number, holds: (seed: number) => boolean) =>
  Array.from({ length: count }, (_, i) => i + 1).filter((seed) => {
    const failed = holds(seed);
    document.body.replaceChildren();
    return failed;
  });

// The guide names it as the way to have the names of all that `fitNodes` shows
function lacksOne(seed: number): boolean {
  const { nodes, upTo } = scene(seed);
  const all = written(nodes);
  if (seed % 3 === 0) all.way("pills");
  nodes.forEach(([id]) => all.mark(id, "selected"));
  all.zoomTo([1, 1, 2][upTo(2)]);
  const ink = all.look().filter(({ does }) => does === "fill");
  // The view is 800 px wide
  return nodes.some(([id], i) => {
    const { x } = all.spot(id);
    const isIn = x > 0 && x < 800;
    return isIn && !ink.some(({ text }) => ` ${text}`.endsWith(` ${i}`));
  });
}

test("each of several selected nodes in view has its name in full", () => {
  expect(scenes(150, lacksOne)).toEqual([]);
});

test("a selected name lies on no other name", () => {
  expect(scenes(150, liesOnAnother)).toEqual([]);
});

test("a selected name keeps its side as its node comes into view from outside", () => {
  expect(scenes(280, changesSide)).toEqual([]);
});

test("a spotlit name that stands where it stands at rest is broken into lines as there", () => {
  expect(scenes(300, isOtherThanAtRest)).toEqual([]);
});
