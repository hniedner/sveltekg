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
    [400, -40],
    [400, 1640],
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

function isOtherThanAtRest(seed: number): boolean {
  const { nodes, one } = scene(seed);
  const [id] = nodes[one];
  const run = (marked: boolean) => {
    const all = written(nodes);
    if (marked) all.mark(id, "spotlit");
    const seen = [0.7, 1, 1.4, 2, 3, 5, 9].map((z) => {
      all.zoomTo(z);
      return own(all.look(), one)
        .map((f) => f.text)
        .join("|");
    });
    document.body.replaceChildren();
    return seen;
  };
  const [a, b] = [run(false), run(true)];
  return a.some((lines, i) => lines !== "" && lines !== b[i]);
}

const scenes = (count: number, holds: (seed: number) => boolean) =>
  Array.from({ length: count }, (_, i) => i + 1).filter((seed) => {
    const failed = holds(seed);
    document.body.replaceChildren();
    return failed;
  });

test("a selected name lies on no other name", () => {
  expect(scenes(150, liesOnAnother)).toEqual([]);
});

test("a selected name keeps its side as its node comes into view from outside", () => {
  expect(scenes(280, changesSide)).toEqual([]);
});

// Scenes in which a name is broken into lines in more than one way from one zoom to another
test.each([17, 35, 53, 153])(
  "a spotlit name is written at each zoom as it is at rest (scene %i)",
  (seed) => {
    expect(isOtherThanAtRest(seed)).toBe(false);
  },
);
