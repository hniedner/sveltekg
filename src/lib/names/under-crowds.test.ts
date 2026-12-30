// What lies under a name among many nodes, some of them far larger than the others: what is found is what looking at
// every node finds, and finding it takes no longer for there being more of them.
import { expect, test } from "vitest";
import { random } from "../../../test/graphs.ts";
import { BESIDE, GROWN, wrongPlaces } from "../../../test/under-reference.ts";
import { spotAt, type Side } from "./spots.ts";
import { Under, type Look, type Mark } from "./under.ts";

const SIDES: Side[] = ["right", "left", "below", "above"];

// More nodes than are looked at one by one, a few of them very large, at any place in their order
function crowd(seed: number) {
  const next = random(seed);
  const upTo = (most: number) => Math.floor(next() * (most + 1));
  const pick = <T>(...all: T[]): T => all[upTo(all.length - 1)];
  const wide = pick(20, 60, 150);
  const nodes = Array.from({ length: 70 + upTo(200) }, () => ({
    ...{ x: upTo(wide) * 25, y: upTo(wide) * 25 },
    size: 4 + upTo(8),
  }));
  const node = () => upTo(nodes.length - 1);
  for (let large = upTo(5); large > 0; large -= 1)
    nodes[node()].size = pick(60, 200, 600);
  const marks: Mark[] = Array.from({ length: upTo(12) }, () => {
    const at = node();
    const { x, y } = nodes[at];
    const [ox, oy] = [upTo(200) - 100, upTo(200) - 100];
    return { at, x, y, ox, oy, r: pick(3, 6, 30), free: pick(0, 4) };
  });
  const spots = Array.from({ length: 1 + upTo(3) }, () =>
    spotAt(
      pick(...SIDES),
      { lines: ["name"], w: pick(20, 60, 140), h: pick(16, 38) },
      pick(4, 8, 20),
    ),
  );
  const under = new Under(nodes, [], marks, [GROWN], BESIDE);
  return { nodes, marks, spots, under, node, pick };
}

test("among many nodes with a few very large ones, a place is told to be taken just where one is under it", () => {
  const wrong: number[] = [];
  for (let seed = 1; seed <= 300 && wrong.length < 5; seed += 1) {
    const all = crowd(seed);
    for (let turn = 0; turn < 8; turn += 1) {
      const at = all.node();
      const floor = all.pick(0.05, 0.4, 1, 3, 8);
      const look: Look = {
        ...{ heads: all.pick(true, false), near: all.pick(true, false, false) },
        ...{ beyond: all.pick(0, 12, 40), most: 0 },
      };
      const said = all.under.until(at, all.spots, floor, look);
      if (wrongPlaces(all, at, all.spots, floor, look, said).length > 0)
        wrong.push(seed);
    }
  }
  expect(wrong).toEqual([]);
});

const RIGHT = spotAt("right", { lines: ["A name"], w: 60, h: 16 }, 8);
const LOOK: Look = { heads: true, beyond: 0, most: 0 };

test("a node somewhat larger than the many others around it is found under a place that only it reaches", () => {
  const nodes = Array.from({ length: 100 }, (_, i) => ({
    ...{ x: 10 * (i % 10), y: 10 * Math.floor(i / 10) },
    size: i === 18 ? 25 : 4,
  }));
  // Below the lowest row, where there is no node but the edge of that one
  const below = spotAt("below", { lines: ["A name"], w: 59, h: 16 }, 6);
  const [taken] = new Under(nodes, [], [], [GROWN]).until(7, [below], 1, LOOK);
  expect(taken).toBeGreaterThan(1);
});

// A square of nodes, 25 apart, and what a name looks at on the average
function looksAt(count: number, floor: number, largest: number): number {
  const across = Math.ceil(Math.sqrt(count));
  const nodes = Array.from({ length: count }, (_, i) => ({
    x: 25 * (i % across),
    y: 25 * Math.floor(i / across),
    size: 8,
  }));
  // Far from all of them, so that it is under no name
  const far = { x: 1e5, y: 1e5, size: largest };
  const under = new Under([...nodes, far], [], [], [GROWN]);
  nodes.forEach((_, node) => under.until(node, [RIGHT], floor, LOOK));
  return under.looked / count;
}

test("one enormous node far off does not make every name look at all the others", () => {
  expect(looksAt(2_000, 1, 20_000)).toBeLessThan(100);
});

// Other nodes under the name's row, much closer together than a name is long: looked for among them, a name's room is searched cell by cell
const OTHERS = Array.from({ length: 400 }, (_, i) => ({
  ...{ x: 3 * (i % 20), y: 40 + 3 * Math.floor(i / 20), size: 8 },
}));

test("a node whose edge alone comes under the end of a name is found among many as it is beside one", () => {
  const taken = (x: number, others: typeof OTHERS) => {
    const nodes = [{ x: 0, y: 0, size: 8 }, { x, y: 0, size: 8 }, ...others];
    return new Under(nodes, [], [], [GROWN]).until(0, [RIGHT], 1, LOOK)[0] > 1;
  };
  // Every pixel about the end of the name, which is 72 from its node
  const places = Array.from({ length: 30 }, (_, i) => 70 + i);
  const beside = places.map((x) => taken(x, []));
  expect(beside).toContain(true);
  expect(beside).toContain(false);
  expect(places.map((x) => taken(x, OTHERS))).toEqual(beside);
});
