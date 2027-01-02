// A hierarchy with boxes: what a node is related to, each kind of relation a box of its own between the two. Every line
// leaves a box at the middle of its side and comes to the next one there, behind none of the others.
import { beforeAll, expect, test } from "vitest";
import {
  behind,
  extent,
  headroom,
  laid,
  near,
  outOfOrder,
  sides,
  type Scene,
} from "../../../test/box-ranks.ts";
import { placeOn } from "../edge-line.ts";
import type { GraphNode } from "../types.ts";
import { fetched } from "./loaded.ts";

beforeAll(() => fetched("hierarchy"));

const WORDS =
  "harbour lantern meadow orchard pebble quarry river saddle timber umbrella valley windmill".split(
    " ",
  );

// A name of about so many letters
function named(letters: number, from: number): string {
  let name = WORDS[from % WORDS.length];
  for (let i = from + 5; name.length < letters; i += 5)
    name += ` ${WORDS[i % WORDS.length]}`;
  return name;
}

// By relation: how long its words are, and the names of what it leads to
type Related = readonly (readonly [words: number, names: readonly number[]])[];

const SIX = [33, 24, 57, 62, 11, 12];
const MANY = Array.from({ length: 123 }, (_, i) => 12 + ((i * 7) % 52));
const SHAPES: Record<string, { name: number; related: Related }> = {
  "one of 11 relations": {
    name: 27,
    related: [
      [17, [20]],
      [15, SIX],
      [14, [10]],
      [22, [16]],
      [27, [16]],
      [38, [20, 20, 37, 21]],
      [20, [23, 12]],
      [35, [19, 19, 20, 19]],
      [22, [22]],
      [36, [23, 20]],
      [31, [33]],
    ],
  },
  "one with a relation of 123": {
    name: 55,
    related: [
      [15, [11]],
      [27, [22, 17]],
      [34, [10, 10]],
      [25, MANY],
      [38, [23, 19, 20, 17]],
    ],
  },
  "one with a single relation": {
    name: 108,
    related: [[17, [9, 16, 10, 11, 9, 12, 10, 12, 11]]],
  },
};

const box = (maxWidth: number) => ({ box: { maxWidth } });
const WIDE = { width: 1140, height: 780 };
const PHONE = { width: 366, height: 600 };

function scene(shape: string, view: Scene["view"], most = 400): Scene {
  const { name, related } = SHAPES[shape];
  const nodes: GraphNode[] = [{ id: "m", label: named(name, 0), type: "this" }];
  const edges = related.flatMap(([words, names], i) => {
    nodes.push({ id: `r${i}`, label: named(words, i), type: "relation" });
    return [
      { source: "m", target: `r${i}` },
      ...names.map((letters, k) => {
        const id = `r${i} n${k}`;
        nodes.push({ id, label: named(letters, i + k), type: "other" });
        return { source: `r${i}`, target: id };
      }),
    ];
  });
  const isWide = view === WIDE;
  return {
    data: { nodes, edges },
    graphStyle: {
      nodeTypes: {
        this: box(isWide ? 180 : 300),
        relation: box(isWide ? 240 : 128),
        other: box(isWide ? most : 180),
      },
    },
    options: { direction: isWide ? "LR" : "TB" },
    view,
  };
}

const all = (one: readonly string[]) => [...new Set(one)];

test.each(Object.keys(SHAPES))(
  "side by side each line leaves %s at the middle of the right side, and comes to the next box at that of the left",
  (shape) => {
    const shown = scene(shape, WIDE);
    const drawn = laid(shown);
    expect(all(sides(drawn))).toEqual(["right > left"]);
    expect(behind(drawn)).toEqual([]);
    expect(near(drawn, 6)).toEqual([]);
    expect(outOfOrder(drawn, shown.data)).toEqual([]);
    // The head of an arrow has room, also where a wide box is at the end of a short line
    expect(Math.min(...headroom(drawn))).toBeGreaterThan(15);
  },
);

test.each(Object.keys(SHAPES))(
  "in a view for one column each line runs beside the boxes of %s, and turns into its own at the left",
  (shape) => {
    const shown = scene(shape, PHONE);
    const drawn = laid(shown);
    expect(all(sides(drawn))).toEqual(["left > left"]);
    expect(behind(drawn)).toEqual([]);
    expect(near(drawn, 6)).toEqual([]);
    expect(outOfOrder(drawn, shown.data)).toEqual([]);
    expect(Math.min(...headroom(drawn))).toBeGreaterThan(15);
    // At 1:1, with what the whole view keeps free beside it
    expect(extent(drawn).width).toBeLessThanOrEqual(PHONE.width - 60);
  },
);

test("a wide view has room for boxes of the usual widths", () => {
  const { width } = extent(laid(scene("one of 11 relations", WIDE)));
  expect(width).toBeLessThanOrEqual(WIDE.width - 60);
});

test.each([
  ["RL", WIDE, "left > right"],
  ["BT", PHONE, "left > left"],
] as const)(
  "with edges that lead back, as for %s, each line is at the same sides",
  (direction, view, both) => {
    const shown = scene("one of 11 relations", view);
    const back = shown.data.edges.map(({ source, target }) => ({
      source: target,
      target: source,
    }));
    const drawn = laid({
      ...shown,
      data: { ...shown.data, edges: back },
      options: { direction },
    });
    expect(all(sides(drawn))).toEqual([both]);
    expect(behind(drawn)).toEqual([]);
    expect(Math.min(...headroom(drawn))).toBeGreaterThan(15);
  },
);

// A node with others under it stands among those without any, where the data have it
test("what has more under it stands in the order of the data too", () => {
  const nodes = ["m", "a", "b", "b1", "b2", "c"].map((id) => ({
    ...{ id, label: id, type: "other" },
  }));
  const edges = ["m a", "m b", "m c", "b b1", "b b2"].map((pair) => {
    const [source, target] = pair.split(" ");
    return { source, target };
  });
  const shown = {
    ...scene("one of 11 relations", WIDE),
    data: { nodes, edges },
  };
  expect(outOfOrder(laid(shown), shown.data)).toEqual([]);
});

test("the second line to a box in one column runs round the others", () => {
  const shown = scene("one of 11 relations", PHONE);
  const { nodes, edges } = shown.data;
  const more = [...edges, { source: "r9", target: "r1 n0" }];
  const drawn = laid({ ...shown, data: { nodes, edges: more } });
  expect(behind(drawn)).toEqual([]);
  expect(all(sides(drawn))).toEqual(["left > left"]);
});

test.each([WIDE, PHONE])(
  "dots among the boxes have room for their names, and no line runs behind a box",
  (view) => {
    const shown = scene("one of 11 relations", view);
    const { this: middle, relation } = shown.graphStyle.nodeTypes!;
    const graphStyle = { nodeTypes: { this: middle, relation } };
    const drawn = laid({ ...shown, graphStyle });
    expect(behind(drawn)).toEqual([]);
    // Two rows of names
    const ys = shown.data.nodes
      .filter(({ type }) => type === "other")
      .map(({ id }) => drawn.places.get(id)!.y);
    ys.slice(1).forEach((y, i) => expect(ys[i] - y).toBeGreaterThan(17));
    expect(near(drawn, 6)).toEqual([]);
  },
);

const wordy = (ids: string) =>
  ids.split(" ").map((id, i) => ({
    ...{ id, label: named(12 + 9 * i, i), type: "other" },
  }));
// Each "a b:type" is an edge from a to b
const joined = (edges: string) =>
  edges.split(", ").map((edge) => {
    const [source, target, type = "is"] = edge.split(/[ :]/);
    return { source, target, type };
  });
const small = (
  ids: string,
  edges: string,
  direction: "LR" | "RL" | "TB" | "BT",
): Scene => ({
  ...scene("one of 11 relations", "LR RL".includes(direction) ? WIDE : PHONE),
  data: { nodes: wordy(ids), edges: joined(edges) },
  options: { direction, hierarchyTypes: ["is"] },
});
const back = (edges: string) => edges.replace(/(\w+) (\w+)/g, "$2 $1");

test.each(["LR", "RL", "TB", "BT"] as const)(
  "a line between two of one rank runs beside the others, also in the first rank, with %s",
  (direction) => {
    const tree = "m a, m b, m c, m d, n d";
    const isBack = direction === "RL" || direction === "BT";
    const edges = `${isBack ? back(tree) : tree}, a b:rel, a d:rel, c d:rel, m n:rel`;
    const drawn = laid(small("m n a b c d", edges, direction));
    expect(behind(drawn)).toEqual([]);
    expect(near(drawn, 6)).toEqual([]);
    const isBeside = drawn.lines.map(({ edge }) => edge.edge.type === "rel");
    const beside = sides(drawn).filter((_, i) => isBeside[i]);
    expect(beside).toHaveLength(4);
    expect(all(beside)).toEqual(["left > left"]);
    // Within what the whole view keeps free
    const first = Math.min(...[...drawn.boxes.values()].map((box) => box.left));
    const least = drawn.lines.flatMap(({ through }) =>
      through.map((at) => at.x),
    );
    expect(first - Math.min(...least)).toBeLessThan(30);
  },
);

test("the lines to a box under two others, and over two ranks, run behind none", () => {
  const edges = "m a, m b, m c, a x, c x, b y, b z, m z, x q, m q";
  for (const direction of ["LR", "RL"] as const) {
    const given = direction === "RL" ? back(edges) : edges;
    const drawn = laid(small("m a b c x y z q", given, direction));
    expect(behind(drawn)).toEqual([]);
    expect(all(sides(drawn))).toEqual([
      direction === "RL" ? "left > right" : "right > left",
    ]);
  }
});

test.each(["RL", "BT"] as const)(
  "with %s, nodes under the same one stand in the order of the data",
  (direction) => {
    const shown = small(
      "m a b b1 b2 c",
      back("m a, m b, m c, b b1, b b2"),
      direction,
    );
    expect(outOfOrder(laid(shown), shown.data)).toEqual([]);
  },
);

// Of three lines beside one column, the second does not hold
test.each([
  ["TB", "m a, m b:no, m c, b b1"],
  ["BT", "a m, b m:no, c m, b1 b"],
] as const)(
  "with %s the strokes of a line beside one column stand on what it has for itself",
  (direction, edges) => {
    const shown = small("m a b b1 c", edges, direction);
    const { lines, places, boxes } = laid({
      ...shown,
      options: { direction },
      graphStyle: {
        ...shown.graphStyle,
        edgeTypes: { no: { mark: "struck" } },
      },
    });
    const { edge, from, to } = lines.find(({ edge }) => edge.mark)!;
    const ends = [places.get(from)!, places.get(to)!] as const;
    const { x, y } = placeOn(edge, ...ends, Number(edge.struckAt));
    expect(y).toBeCloseTo(places.get("b")!.y);
    expect(boxes.get("b")!.left - x).toBeGreaterThan(20);
    expect(boxes.get("b")!.left - x).toBeLessThan(42);
  },
);

// A line between two of one rank comes to a box at the left, as the one from before it does
test.each([
  ["LR", "m a, m b, a b:no"],
  ["LR", "m a, m b:no, a b:rel"],
  ["RL", "m a, m b, a x, b y, a b:no"],
  ["RL", "m a, m b, b x:no, a x, a b:rel"],
] as const)(
  "with %s, where lines are %s, the strokes stand on none of the others",
  (direction, edges) => {
    const shown = small("m a b x y", edges, direction);
    const { lines, places } = laid({
      ...shown,
      options: {
        direction,
        hierarchyTypes: ["is", "no"].slice(0, edges.endsWith("a b:no") ? 1 : 2),
      },
      graphStyle: {
        ...shown.graphStyle,
        edgeTypes: { no: { mark: "struck" } },
      },
    });
    const { edge, from, to } = lines.find(({ edge }) => edge.mark)!;
    const { x, y } = placeOn(
      edge,
      places.get(from)!,
      places.get(to)!,
      Number(edge.struckAt),
    );
    for (const other of lines.filter(({ edge }) => !edge.mark))
      other.through.slice(1).forEach((b, i) => {
        const a = other.through[i];
        const long = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const along =
          ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / long;
        const at = Math.min(1, Math.max(0, along));
        const away = Math.hypot(
          a.x + at * (b.x - a.x) - x,
          a.y + at * (b.y - a.y) - y,
        );
        expect(away).toBeGreaterThan(5);
      });
  },
);

// Seen where it turns in, a line has its own colour up to there, and its strokes are on no other one
test("of the lines that run down one column together the longest is drawn first, and strokes stand after the turn", () => {
  const shown = scene("one of 11 relations", PHONE);
  const edges = shown.data.edges.map((edge) => ({
    ...edge,
    type: ["r8", "r9", "r10"].includes(edge.target) ? "no" : "has",
  }));
  const { lines, places, boxes } = laid({
    ...shown,
    data: { ...shown.data, edges },
    graphStyle: { ...shown.graphStyle, edgeTypes: { no: { mark: "struck" } } },
  });
  const down = lines
    .filter(({ from }) => from === "m")
    .map(({ to }) => places.get(to)!.y);
  expect(down).toEqual([...down].sort((a, b) => a - b));
  const struck = lines.filter(({ edge }) => edge.mark);
  expect(struck).toHaveLength(3);
  for (const { edge, from, to } of struck) {
    const at = [places.get(from)!, places.get(to)!] as const;
    const { x, y } = placeOn(edge, ...at, Number(edge.struckAt));
    expect(y).toBeCloseTo(at[1].y);
    // The next one begins 16 before the box
    expect(boxes.get(to)!.left - x).toBeGreaterThan(20);
    expect(boxes.get(to)!.left - x).toBeLessThan(42);
  }
});

test("when a box gets another size the others make room, and the picture stays as it was", () => {
  const shown = scene("one of 11 relations", WIDE);
  const first = laid(shown);
  const nodes = shown.data.nodes.map((node) =>
    node.id === "r0 n0" ? { ...node, label: named(70, 3) } : node,
  );
  const next = laid(
    { ...shown, data: { ...shown.data, nodes } },
    first.positions,
  );
  expect(next.fit).toBe(false);
  expect(next.places).not.toEqual(first.places);
  expect(near(next, 6)).toEqual([]);
  // The same once more moves nothing
  const again = laid(
    { ...shown, data: { ...shown.data, nodes } },
    next.positions,
  );
  expect(again.places).toEqual(next.places);
});
