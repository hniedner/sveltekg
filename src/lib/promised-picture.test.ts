// What the picture of a whole graph and its names promise, whatever the graph: on made-up graphs of several shapes and
// sizes, in three views. A character is taken to be as wide as in an ordinary font; real fonts are for the browser specs.
import { expect, test } from "vitest";
import { graph } from "../../test/graphs.ts";
import {
  scattered,
  SHAPES,
  VIEWS,
  type ShapeName,
  type ViewName,
} from "../../test/made-up.ts";
import {
  apartDots,
  brokenLines,
  onDots,
  onEachOther,
  runThrough,
  saidTwice,
} from "../../test/picture-checks.ts";
import { wholeView, type Written } from "../../test/whole-view.ts";
import type { Cover } from "./names/choice.ts";

type Case = readonly [shape: ShapeName, size: number, view: ViewName];

const crossed = (shapes: ShapeName[], sizes: number[]): Case[] =>
  shapes.flatMap((shape) =>
    sizes.flatMap((size) =>
      (Object.keys(VIEWS) as ViewName[]).map(
        (view) => [shape, size, view] as const,
      ),
    ),
  );

const SHAPED = Object.keys(SHAPES) as ShapeName[];
const ALL = [
  ...crossed(SHAPED, [7, 30, 48, 99, 100, 101]),
  ...crossed(["centred", "wide", "deep", "twoParents"], [200]),
  ...(["centred", "wide", "deep"] as const).map(
    (shape) => [shape, 500, "wide"] as const,
  ),
];

// Laid out once for all the claims about it, when the first of them is made
type Seen = ReturnType<typeof wholeView>;
const known = new Map<string, Seen>();
function shown([shape, size, view]: Case) {
  const key = `${shape} ${size} ${view}`;
  const it =
    known.get(key) ?? wholeView(SHAPES[shape](size), { view: VIEWS[view] });
  known.set(key, it);
  return it;
}

test.each(ALL)("%s of %i nodes, %s view: no dot lies on another", (...of) => {
  const { dots } = shown(of);
  expect(dots()).toHaveLength(of[1]);
  expect(apartDots(dots())).toEqual([]);
});

test("1,500 nodes: no dot lies on another", () => {
  const { dots } = wholeView(SHAPES.twoParents(1500), { view: VIEWS.wide });
  expect(dots()).toHaveLength(1500);
  expect(apartDots(dots())).toEqual([]);
});

test.each(ALL)(
  "%s of %i nodes, %s view: the same data give the same dots and names",
  (shape, size, view) => {
    const picture = () => {
      const it = wholeView(SHAPES[shape](size), { view: VIEWS[view] });
      return [it.dots(), it.names()];
    };
    const first = shown([shape, size, view]);
    expect(picture()).toEqual([first.dots(), first.names()]);
  },
);

test.each(ALL)(
  "%s of %i nodes, %s view: names that are chosen anew are the same",
  (shape, size, view) => {
    const { names, choose } = wholeView(SHAPES[shape](size), {
      view: VIEWS[view],
    });
    const before = names();
    choose();
    expect(names()).toEqual(before);
  },
);

// As far as the view comes closer, by the steps of its button and in between
const closerIn = (closest: number) =>
  [1, 1.1, 1.5, 2.25, 3.4, 5, 7.6, 11.4, closest].filter((z) => z <= closest);

test.each(ALL)(
  "%s of %i nodes, %s view: at every zoom no name lies on another or on a dot",
  (...of) => {
    const { names, dots, closest } = shown(of);
    expect(names(closest()).length).toBeGreaterThan(0);
    for (const zoom of closerIn(closest()))
      expect([
        zoom,
        onEachOther(names(zoom)),
        onDots(names(zoom), dots(zoom)),
      ]).toEqual([zoom, [], []]);
  },
);

// Where the three buttons over the drawing are, at its top right
const buttons = (width: number) => [
  { x: width - 114, y: 8, width: 106, height: 32 },
];

test.each(ALL)(
  "%s of %i nodes, %s view: whole, no name runs beyond the edge or under the buttons",
  (shape, size, view) => {
    const screen = VIEWS[view];
    const [cover] = buttons(screen.width);
    const { names } = wholeView(SHAPES[shape](size), {
      view: screen,
      covers: [cover],
    });
    const isOut = ({ x, y, width, height }: Written) =>
      x < 0 || y < 0 || x + width > screen.width || y + height > screen.height;
    const isUnder = ({ x, y, width, height }: Written) =>
      x + width > cover.x &&
      y < cover.y + cover.height &&
      y + height > cover.y &&
      x < cover.x + cover.width;
    expect(names().filter((name) => isOut(name) || isUnder(name))).toEqual([]);
  },
);

test.each(ALL)(
  "%s of %i nodes, %s view: while zooming in no name that shows goes or changes its side",
  (...of) => {
    const { names, closest } = shown(of);
    const lost: string[] = [];
    let before = new Map<string, string>();
    for (const zoom of closerIn(closest())) {
      const now = new Map(names(zoom).map(({ id, side }) => [id, side]));
      before.forEach((side, id) => {
        if (now.get(id) !== side) lost.push(`${id} ${side} at ${zoom}`);
      });
      before = now;
    }
    expect(lost).toEqual([]);
  },
);

test.each(ALL)(
  "%s of %i nodes, %s view: no two names are cut to the same text, nor one to what another says in full",
  (shape, size, view) => {
    const { names, closest } = shown([shape, size, view]);
    const labels = SHAPES[shape](size).nodes.map(({ label }) => label);
    for (const zoom of closerIn(closest()))
      expect(saidTwice(names(zoom), labels)).toEqual([]);
  },
);

// Names that differ at their ends only, and in a narrow view are all cut
test("names that begin alike are not cut to the same text", () => {
  const long =
    "the very same beginning of a long name that goes on and on and on, number";
  const data = SHAPES.centred(12);
  const nodes = data.nodes.map(({ id }, i) => ({ id, label: `${long} ${i}` }));
  const { names, closest } = wholeView(
    { ...data, nodes },
    { view: VIEWS.narrow },
  );
  const labels = nodes.map(({ label }) => label);
  expect(names(closest())).toHaveLength(12);
  for (const zoom of closerIn(closest()))
    expect(saidTwice(names(zoom), labels)).toEqual([]);
});

test.each(crossed(SHAPED, [7, 9, 30, 48, 99]))(
  "%s of %i nodes, %s view: at the closest view every node has its name, uncut",
  (shape, size, view) => {
    const { names, closest } = shown([shape, size, view]);
    const bare = (text: string) => text.replace(/\s+/g, "");
    const written = names(closest()).map(({ id, lines }) => [
      id,
      bare(lines.join("")),
    ]);
    expect(written.sort()).toEqual(
      SHAPES[shape](size)
        .nodes.map(({ id, label }) => [id, bare(label)])
        .sort(),
    );
  },
);

test.each(crossed(["centred"], [7, 30, 48, 99, 101, 200]))(
  "%s of %i nodes, %s view: the node in the middle, joined to most others, has its name",
  (...of) => {
    expect(
      shown(of)
        .names()
        .map(({ id }) => id),
    ).toContain("n0");
  },
);

test.each(crossed(["wide", "deep", "twoParents"], [7, 30, 41, 47, 99, 101]))(
  "%s of %i nodes, %s view: the root has its name",
  (...of) => {
    expect(
      shown(of)
        .names()
        .map(({ id }) => id),
    ).toContain("n0");
  },
);

test.each(
  crossed(["centred", "wide", "twoParents"], [7, 30]).filter(
    ([, , view]) => view === "wide",
  ),
)(
  "%s of %i nodes, %s view: with free ground beside every node no name is withheld",
  (...of) => {
    expect(shown(of).names()).toHaveLength(of[1]);
  },
);

// Trees, also with second parents. In graphs with circles a line can run through a dot: not held here
test.each(crossed(["wide", "deep", "twoParents"], [7, 30, 48, 99, 101, 200]))(
  "%s of %i nodes, %s view: no line of a hierarchy runs through a dot",
  (shape, size, view) => {
    const { lines, dots } = wholeView(SHAPES[shape](size), {
      view: VIEWS[view],
      layout: "hierarchy",
    });
    expect(lines().length).toBeGreaterThanOrEqual(size - 1);
    expect(runThrough(lines(), dots())).toEqual([]);
  },
);

const DRAWN = {
  radial: { layout: "radial" },
  "hierarchy BT": { layout: "hierarchy", options: { direction: "BT" } },
  "hierarchy TB": { layout: "hierarchy", options: { direction: "TB" } },
  "hierarchy LR": { layout: "hierarchy", options: { direction: "LR" } },
  "hierarchy RL": { layout: "hierarchy", options: { direction: "RL" } },
} as const;
// Rows of a single column are closest between 48 and 100 nodes
const CLOSE = [...ALL, ...crossed(SHAPED, [71, 85])];

const brokenIn = (all: readonly Case[], look: (of: Case) => Seen) =>
  all.flatMap((of) => {
    const { lines, dots } = look(of);
    return brokenLines(lines(), dots()).map(
      (line) => `${of.join(" ")} ${line}`,
    );
  });

// A point that is no place hides what lies under every name of the graph, and is nothing that a graphics card can draw
test.each(Object.entries(DRAWN))(
  "%s: every line leads from its source to its target, in graphs of all shapes and sizes and in all views",
  (_, asked) => {
    const look = ([shape, size, view]: Case) =>
      wholeView(SHAPES[shape](size), { view: VIEWS[view], ...asked });
    expect(brokenIn(CLOSE, look)).toEqual([]);
  },
  60_000,
);

test("whatever `auto` chooses, every line leads from its source to its target", () => {
  expect(brokenIn(CLOSE, shown)).toEqual([]);
}, 60_000);

// Where shapes are regular, rows have room that they lack elsewhere
test.each(["radial", "hierarchy"] as const)(
  "%s: in graphs of no regular shape no dot lies on another, and every line leads from its source to its target",
  (layout) => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= 24; seed += 1)
      for (const view of Object.values(VIEWS)) {
        const { dots, lines } = wholeView(scattered(seed), { view, layout });
        const through =
          layout === "hierarchy" ? runThrough(lines(), dots()) : [];
        const all = [apartDots(dots()), brokenLines(lines(), dots()), through];
        for (const each of all.flat())
          wrong.push(`${seed} at ${view.width}: ${each}`);
      }
    expect(wrong).toEqual([]);
  },
  20_000,
);

test("no name lies on a line that leads past the middle from one side to the other", () => {
  const edges =
    "bellows>anchor bellows>lantern anchor>lantern kettle>bellows kettle>lantern";
  const data = graph("kettle lantern anchor bellows", edges);
  const { lines, names } = wholeView(data, { view: VIEWS.wide });
  const middle = names().find(({ id }) => id === "lantern")!;
  const past = lines().filter(
    ({ source, target }) => ![source, target].includes("lantern"),
  );
  expect(past).toHaveLength(2);
  for (const { through } of past)
    for (const { x, y } of through)
      if (x > middle.x && x < middle.x + middle.width)
        expect(y < middle.y || y > middle.y + middle.height).toBe(true);
});

test("names go out from under a part that is laid over the view later, when they are chosen anew", () => {
  const covers: Cover[] = [];
  const { names, choose } = wholeView(SHAPES.wide(99), {
    ...{ view: VIEWS.middle, covers },
  });
  names();
  const map = { x: 652, y: 448, width: 160, height: 104 };
  covers.push(map);
  const under = () =>
    names().filter(
      ({ x, y, width, height }) =>
        x < map.x + map.width &&
        x + width > map.x &&
        y < map.y + map.height &&
        y + height > map.y,
    );
  // They stand still for as long as nothing asks for another choice
  expect(under()).not.toEqual([]);
  choose();
  expect(under()).toEqual([]);
});

test("names in one narrow column that would all be cut to the same text stand in full, each beside its node", () => {
  const ids = ["top", "second", "third", "fourth", "fifth"];
  const nodes = ids.map((id) => ({
    id,
    label: `A name of quite some length, as the node ${id} has it`,
  }));
  // The third is joined to three, and would be named in any case, also above its row
  const links = [
    ...ids.slice(1).map((id, i) => [id, ids[i]]),
    ["third", "top"],
  ];
  const edges = links.map(([source, target]) => ({
    ...{ source, target, type: "is_a" },
  }));
  const it = wholeView(
    { nodes, edges },
    { view: { width: 300, height: 400 }, layout: "hierarchy" },
  );
  const names = it.names();
  expect(names.map(({ id }) => id)).toEqual(ids);
  expect(names.map(({ lines }) => lines.join(" "))).toEqual(
    nodes.map(({ label }) => label),
  );
  expect(names.map(({ side }) => side)).toEqual(ids.map(() => "right"));
  expect(onEachOther(names)).toEqual([]);
});

// Of about 100 characters
const LONG =
  "with a lid of brass and two handles of cedar for long journeys to the north in the first weeks of winter";

test.each(crossed(["centred", "wide", "dense"], [200]))(
  "%s of %i nodes, %s view: very long names stand in full at the closest view, but for one in a hundred that others leave no room, and only there on more than three lines",
  (shape, size, view) => {
    const { nodes, edges } = SHAPES[shape](size);
    const long = nodes.map((node, i) =>
      i % 3 === 0 ? { ...node, label: `${i} ${LONG}` } : node,
    );
    const layout = "radial";
    const asked = { view: VIEWS[view], layout } as const;
    const it = wholeView({ nodes: long, edges }, asked);
    const high = (closer: number) =>
      it.names(closer).filter(({ lines }) => lines.length > 3);
    expect([1, 2, 5, 10].flatMap(high)).toEqual([]);
    const cutIn = (seen: typeof it) =>
      seen
        .names(seen.closest())
        .filter(({ lines }) => lines[lines.length - 1].endsWith("…"));
    const cut = cutIn(it);
    expect(cut.length).toBeLessThanOrEqual(size / 100);
    // The dots and lines leave each of them its room: with no other name there it stands in full
    for (const { id } of cut) {
      const alone = long.map((node) =>
        node.id === id ? node : { ...node, label: "" },
      );
      const one = wholeView({ nodes: alone, edges }, asked);
      expect(one.names(one.closest()).map((name) => name.id)).toEqual([id]);
      expect(cutIn(one)).toEqual([]);
    }
  },
);
