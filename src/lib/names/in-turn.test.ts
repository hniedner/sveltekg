// The names of a closer view are looked for in parts: what is left in the middle is not lost. And when they are first
// looked for at all.
import { expect, test } from "vitest";
import { Keys, toGraph } from "../graph.ts";
import { resolveStyles } from "../style.ts";
import { choose, NOTHING, type Parts } from "./choice.ts";
import { Chooser } from "./chooser.ts";
import { finished } from "./parts.ts";
import type { Text } from "./spots.ts";
import { graph, random } from "../../../test/graphs.ts";

const TEXT: Text = {
  width: (text) => 7 * text.length,
  height: 16,
  cut: (text) => text,
  most: 200,
};

// Forty nodes so near each other that most names have room only closer up
const ids = Array.from({ length: 40 }, (_, i) => `node number ${i}`);
const data = {
  nodes: ids.map((label, i) => ({ id: `n${i}`, label })),
  edges: graph("a").edges,
};

const inRows = data.nodes.map((_, i) => ({
  x: 12 * (i % 8),
  y: 9 * Math.floor(i / 8),
}));

function partsOf(letters: number, larger = 1, at = inRows): Parts {
  const places = new Map(data.nodes.map(({ id }, i) => [id, at[i]]));
  const drawn = toGraph(data, resolveStyles(data, {}), places, new Keys(), {
    runOf: () => ({}),
    sight: { ground: "light", share: 1 },
  });
  return {
    sigma: {
      getGraph: () => drawn,
      getDimensions: () => ({ width: 800 * larger, height: 600 * larger }),
      getCamera: () => ({ ratio: 1 }),
    },
    share: () => 1,
    letters: () => letters,
    middle: () => ({ x: 42, y: 18 }),
    covers: () => [],
  };
}

const NAMING = {
  order: data.nodes.map(({ id }) => id),
  ranks: new Map<string, number>(),
  parents: new Map<string, string>(),
};

// So strewn that names find room at many zooms
function scattered() {
  const next = random(2);
  return data.nodes.map(() => ({ x: 400 * next(), y: 300 * next() }));
}

const chosen = (at = inRows) =>
  finished(
    choose(partsOf(1, 1, at), TEXT, NAMING, 1, { shows: () => true }, NOTHING),
  );

// From which zoom each name shows
const shown = ({ placed }: { placed: ReturnType<typeof chosen>["placed"] }) =>
  [...placed].map(([key, { spot }]) => [key, spot.from]).sort();

test("names that were looked for and left in the middle, wherever that was, are there once they are asked for again", () => {
  const strewn = scattered();
  const whole = chosen(strewn);
  const atWhole = shown(whole);
  finished(whole.find(8));
  expect(shown(whole)).not.toEqual(atWhole);
  const lost: number[] = [];
  let isDone = false;
  for (let parts = 1; !isDone; parts += 3) {
    const left = chosen(strewn);
    const work = left.find(8);
    for (let part = 0; part < parts && !isDone; part += 1)
      isDone = work.next().done === true;
    finished(left.find(8));
    if (JSON.stringify(shown(left)) !== JSON.stringify(shown(whole)))
      lost.push(parts);
  }
  expect(lost).toEqual([]);
});

// The names once a view, in which the whole graph was seen, has grown by a fifth: no other view, but closer. Two views
// are others from a quarter on (OTHER in chooser.ts), and names are looked for again from a step in the zoom on: between
function grown(parts: Parts, whole: number) {
  const chooser = new Chooser(parts, () => TEXT);
  chooser.moved({ arrived: true, naming: NAMING });
  chooser.refresh(whole, true);
  const before = shown(chooser);
  chooser.refresh(1.2 * whole, true);
  return { before, after: shown(chooser) };
}

test("where letters are smaller, names are looked for as far as for letters of full size that much closer", () => {
  const strewn = scattered();
  const half = grown(partsOf(0.5, 1, strewn), 0.5);
  const full = grown(partsOf(1, 2, strewn), 1);
  expect(full.after).not.toEqual(full.before);
  expect(half.after).toEqual(full.after);
});

test("names are chosen for nodes that nothing is said to move", () => {
  const chooser = new Chooser(partsOf(1), () => TEXT);
  chooser.refresh(1, true);
  expect(chooser.placed.size).toBeGreaterThan(0);
});

test("after a new layout no name is chosen until it is known how large the graph is seen", () => {
  const chooser = new Chooser(partsOf(1), () => TEXT);
  chooser.moved({ arrived: true, anew: true, naming: NAMING });
  expect(chooser.refresh(1, true)).toBe(true);
  expect(chooser.placed.size).toBe(0);
  chooser.ends(1);
  chooser.refresh(1, true);
  expect(chooser.placed.size).toBeGreaterThan(0);
});
