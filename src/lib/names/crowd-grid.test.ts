// The grid that finds which names are in the way finds what a look at every name finds.
import { expect, test } from "vitest";
import { Crowd, furthestOf, type Reach } from "./crowd.ts";
import { lastIn, phasesFrom, type Phase } from "./swell.ts";
import { lastMeeting, type Placed } from "./through.ts";
import { random } from "../../../test/graphs.ts";

// Nodes that have their size from a zoom of 1 on, and grow with the view before that
const PHASES: Phase[] = [
  { from: 1, to: Infinity, at: 1, by: 0 },
  { from: 0, to: 1, at: 0, by: 1 },
];

// A name of any size, to any side of its node, in a view that is crowded at this zoom
function nameOf(next: () => number, zoom: number, large: number): Placed {
  const about = (far: number) => far * (2 * next() - 1);
  return {
    x: (1500 * next()) / zoom,
    y: (900 * next()) / zoom,
    x0: about(120 * large),
    y0: about(50 * large),
    x1: about(12),
    y1: about(8),
    w: 10 + 190 * large * next(),
    h: 16 + 32 * large * next(),
  };
}

const meetsFrom = (zoom: number, one: Placed, other: Placed) =>
  lastIn(phasesFrom(PHASES, zoom), zoom, (phase) =>
    lastMeeting(one, other, phase),
  );

// What the grid tells otherwise than a look at every name that is there
function wrong(
  crowd: Crowd<Placed>,
  there: ReadonlySet<Placed>,
  one: Placed,
  zoom: number,
): string[] {
  const inTheWay = [...there].filter((it) => meetsFrom(zoom, one, it) > zoom);
  const told = crowd.meeting(one);
  const until = crowd.meets(one);
  const ends = inTheWay.map((it) => meetsFrom(zoom, one, it));
  const faults: string[] = [];
  if (
    told.length !== inTheWay.length ||
    !inTheWay.every((it) => told.includes(it))
  )
    faults.push(`all: ${told.length} of ${inTheWay.length}`);
  if (ends.length ? !ends.includes(until) : until !== 0)
    faults.push(`until ${until}`);
  return faults;
}

// Names come and go; after each the grid is asked about one more
function tried(seed: number, zoom: number, least: Reach | undefined) {
  const next = random(seed);
  const small = Array.from({ length: 60 }, () => nameOf(next, zoom, 0.3));
  const crowd = new Crowd(zoom, least ?? furthestOf(small), PHASES);
  const there = new Set<Placed>();
  const faults: string[] = [];
  let met = 0;
  for (let step = 0; step < 150; step += 1) {
    // Some reach far further than the grid was made for
    const name =
      step < small.length ? small[step] : nameOf(next, zoom, step % 4 ? 1 : 3);
    crowd.add(name);
    there.add(name);
    if (step % 3 === 2) {
      const gone = [...there][Math.floor(next() * there.size)];
      crowd.remove(gone);
      there.delete(gone);
    }
    const one = nameOf(next, zoom, step % 2 ? 1 : 3);
    met += crowd.meeting(one).length;
    faults.push(
      ...wrong(crowd, there, one, zoom).map((it) => `${step}: ${it}`),
    );
  }
  return { faults, met };
}

test.each(
  [0.3, 1, 2.5].flatMap((zoom) =>
    [undefined, { x: 1, y: 1 }, { x: 400, y: 100 }].map((least) => ({
      zoom,
      least,
    })),
  ),
)(
  "at a zoom of $zoom, made for names that reach $least, the grid finds every name in the way and no other",
  ({ zoom, least }) => {
    let all = 0;
    for (const seed of [1, 2, 3, 4]) {
      const { faults, met } = tried(seed, zoom, least);
      expect(faults, `seed ${seed}`).toEqual([]);
      all += met;
    }
    // There is something to find
    expect(all).toBeGreaterThan(100);
  },
);

// Two names whose boxes reach towards each other as far as they go, so that their nodes are as far apart as those of
// two names that meet can be: `across` 1 side by side, `up` 1 one over the other
const FULL: Phase = { from: 0, to: Infinity, at: 1, by: 0 };
function pair(shift: number, size: number, across: number, up: number) {
  const zoom = 1;
  const nameAt = (x: number, y: number, towards: number) => ({
    ...{ x, y, w: size, h: 16 },
    ...{ x0: towards * across * 20, x1: towards * across * 90 },
    ...{ y0: towards * up * 20, y1: towards * up * 30 },
  });
  const one = nameAt(shift, shift, 1);
  const otherAt = (apart: number) =>
    nameAt(
      shift + across * (220 + size + apart),
      shift + up * (100 + 16 + apart),
      -1,
    );
  // The furthest at which they meet, from where they surely do not
  let apart = 50;
  while (apart > -50 && lastMeeting(one, otherAt(apart), FULL) <= zoom)
    apart -= 0.5;
  return { zoom, one, other: otherAt(apart) };
}

test.each([
  ["side by side", 1, 0],
  ["one over the other", 0, 1],
])(
  "two names %s whose nodes are as far apart as can be are found, wherever they lie in the grid",
  (_, across, up) => {
    const missed: string[] = [];
    for (let shift = 0; shift < 300; shift += 1)
      for (const size of [20, 120, 400])
        for (const least of [1, 40, 150]) {
          const { zoom, one, other } = pair(shift, size, across, up);
          const crowd = new Crowd(zoom, { x: least, y: least }, [FULL]);
          crowd.add(other);
          if (crowd.meeting(one).length !== 1)
            missed.push(`${shift} ${size} ${least}`);
        }
    expect(missed).toEqual([]);
  },
);
