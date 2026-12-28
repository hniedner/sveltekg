// Names beyond the first two hundred stand only where their layout has left room. Where that is taken they wait, and
// closer than twice the whole graph they take another place over few lines, and from four times on any.
import { expect, test } from "vitest";
import { name, placedIn, TEXT, wall } from "../../../test/name-crowds.ts";
import type { Mark } from "./under.ts";

const room = { side: "right", lines: 1, width: 100 } as const;

// Names with their room under a line, at these numbers, far from each other; all others are of nothing
function waiting(
  numbers: readonly number[],
  { isMarked = false, isPills = false, isHemmed = false, text = TEXT } = {},
) {
  const names = Array.from({ length: Math.max(...numbers) + 1 }, (_, i) =>
    name(numbers.includes(i) ? "Heart" : "", 0, 200 * i, {
      ...{ room, marked: isMarked },
    }),
  );
  // Which runs from each node to the right, under its room
  const ways = numbers.map((i) => wall(0, 200 * i, 300, 200 * i));
  // Heads of arrows all round their nodes, which grow with the view
  const marks: Mark[] = isHemmed
    ? numbers.map((at) => ({
        ...{ at, x: 0, y: 200 * at },
        ...{ ox: 0, oy: 0, r: 2000, free: 0 },
      }))
    : [];
  const at = placedIn(
    { names, ways, marks, isPills, whole: 4, isGrown: true },
    text,
  );
  return (closer: number) => [...at(closer).keys()].sort((a, b) => a - b);
}

// One among the first, and others further and further beyond them
const NUMBERS = [100, 300, 500, 700];

test("a name whose room is taken waits for it, and takes another place once the view is more than twice as close", () => {
  // The first two hundred may stand anywhere from the start
  const at = waiting(NUMBERS);
  expect(at(1)).toEqual([100]);
  expect(at(1.9)).toEqual([100]);
  expect(at(2.5)).toEqual(NUMBERS);
});

test.each([0, 250])(
  "over the heads of arrows it goes only closer still, as the name with the number %i",
  (number) => {
    const at = waiting([number], { isHemmed: true });
    expect(at(6)).toEqual([]);
    expect(at(12)).toEqual([number]);
  },
);

test("the places of a name that waits are made up once, not anew at every closer zoom", () => {
  let measured = 0;
  const width = (of: string) => ((measured += 1), TEXT.width(of));
  const at = waiting([250], {
    ...{ isPills: true, isHemmed: true, text: { ...TEXT, width } },
  });
  at(12);
  const once = measured;
  expect(once).toBeGreaterThan(0);
  expect(at(100)).toEqual([]);
  expect(measured).toBe(once);
});

test.each([
  ["a plain name waits on", false, [] as number[]],
  ["one that is to be named in any case goes over them", true, [250]],
])("on pills, among arrow heads %s", (_, isMarked, shown) => {
  const at = waiting([250], { isMarked, isPills: true, isHemmed: true });
  expect(at(12)).toEqual(shown);
});

test("closer than whole a name whose room is taken waits for it, though another side has come free", () => {
  // Under every side at the whole view; the wall at the left is soon further out than the name reaches
  // Four of each, more than a name may cover
  const ways = [0, 1, 2, 3].flatMap((i) =>
    [
      wall(0, i - 1, 300, i - 1),
      wall(-20 - i, -300, -20 - i, 300),
      wall(-300, 10 + i, 300, 10 + i),
      wall(-300, -10 - i, 300, -10 - i),
    ].map((way) => ({ ...way, from: 1, to: 1 })),
  );
  const names = [name("Heart", 0, 0, { room }), name("", 1000, 1000)];
  const at = placedIn({ names, ways, whole: 1, isGrown: true });
  expect(at(1).size).toBe(0);
  expect(at(1.9).size).toBe(0);
  // Soon after it is twice as close it takes that side
  expect(at(2.5).size).toBe(1);
});

test("where the graph is whole, a name with one place only in its layout has it, and all four names show", () => {
  // The first has its layout's room at its right and no other place; the last is to stand near it
  const only = { side: "right", lines: 1, width: 65, only: true } as const;
  const names = [
    name("a with", 44, -58, { room: only, family: true }),
    name("of", 125, -33),
    name("kettle", 114, 60),
    name("handle", 78, -30),
  ];
  const points = [names[0], names[2]].flatMap(({ x, y }) => [x, y]);
  const ways = [{ points, from: 0, to: 2 }];
  const at = placedIn({ names, ways, whole: 0.5, isPills: true });
  expect([...at(1).keys()].sort()).toEqual([0, 1, 2, 3]);
});

test("of many names that wait, the two hundred most important come at one step closer, and the others at the next", () => {
  const numbers = Array.from({ length: 250 }, (_, i) => 200 + i);
  const at = waiting(numbers);
  expect(at(2)).toEqual([]);
  expect(at(2.4)).toEqual(numbers.slice(0, 200));
  expect(at(2.8)).toEqual(numbers);
});

test("names that find no place even then do not keep the less important ones from theirs", () => {
  // Two hundred with six lines of others in each of sixteen directions, more than a name may cover, and one with one
  const names = Array.from({ length: 401 }, (_, i) =>
    name(i < 200 ? "" : "Heart", 0, 200 * i, { room }),
  );
  const ways = names.slice(200).flatMap(({ y }, i) => {
    const count = i < 200 ? 96 : 16;
    return Array.from({ length: count }, (_, k) => {
      const turn = (2 * Math.PI * k) / count;
      return wall(0, y, 90 * Math.cos(turn), y + 90 * Math.sin(turn));
    });
  });
  const at = placedIn({ names, ways, whole: 4, isGrown: true });
  expect(at(2.4).size).toBe(0);
  expect([...at(2.8).keys()]).toEqual([400]);
});

test("on pills it waits on rather than cover a line of its own node, until it is free of that", () => {
  // The line from the third to the first runs beside the only places that the others leave to the third
  const [left, above] = [
    { side: "left", lines: 1, width: 46 },
    { side: "above", lines: 2, width: 108 },
  ] as const;
  const names = [
    name("a amber", 6, -5, { size: 4, heads: 8, rank: 3, room: left }),
    name("of of", 3, -20, {
      ...{ size: 6, leads: true, rank: 1, family: true },
      room: { ...left, width: 142 },
    }),
    name("a", -11, 3, {
      ...{ size: 4, heads: 8, leads: true, rank: 2 },
      room: above,
    }),
    name("of handle amber drum of lantern of drum of", -11, 8, { size: 4 }),
  ];
  const ways = [{ points: [6, -5, -11, 3], from: 0, to: 2 }];
  const at = placedIn({ names, ways, whole: 0.5, isPills: true });
  expect([...at(2.5).keys()].sort()).toEqual([0, 1, 3]);
  expect(at(3.4).get(2)).toMatchObject({ side: "below", ground: false });
});
