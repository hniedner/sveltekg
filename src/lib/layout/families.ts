// Where the nodes of rings stand so that children are beside their parent. The numbers of a ring go round it in its
// order, as angles; they may be beyond a full turn, but the last is less than one from the first.

/** A node of a ring, and the number of its parent in the ring inside it; none has one in the first ring */
export interface Member {
  readonly id: string;
  readonly parent: number;
}
export type Ring = readonly Member[];

const TURN = 2 * Math.PI;

interface Wish {
  readonly angle: number;
  readonly weight: number;
}
// Of a node that has no children to stand by: it is moved before one that has
const LIGHT = 1e-3;

// Neighbours that stand as close as they may, by the angle that the first of them would have at the start of the ring
interface Block extends Wish {
  readonly count: number;
}

const joined = (a: Block, b: Block): Block => {
  const weight = a.weight + b.weight;
  return {
    angle: (a.angle * a.weight + b.angle * b.weight) / weight,
    weight,
    count: a.count + b.count,
  };
};

// The angles that are together closest to the wishes and at least `room` apart, by least squares: those that would come
// too close stand side by side about the mean of what they want (pool adjacent violators)
function parted(wishes: readonly Wish[], room: number): number[] {
  const blocks: Block[] = [];
  wishes.forEach(({ angle, weight }, index) => {
    let block: Block = { angle: angle - index * room, weight, count: 1 };
    while (blocks.length > 0 && blocks[blocks.length - 1].angle > block.angle)
      block = joined(blocks.pop()!, block);
    blocks.push(block);
  });
  return blocks
    .flatMap(({ angle, count }) => Array.from({ length: count }, () => angle))
    .map((angle, index) => angle + index * room);
}

// The same round the ring: of three rounds the one in the middle has its neighbours on both sides
function settled(wishes: readonly Wish[], room: number): number[] {
  const rounds = [-TURN, 0, TURN].flatMap((turn) =>
    wishes.map(({ angle, weight }) => ({ angle: angle + turn, weight })),
  );
  return parted(rounds, room).slice(wishes.length, 2 * wishes.length);
}

// The children of each node of a ring, as the first and the last of them in the ring beyond it
function broods(beyond: Ring): Map<number, [number, number]> {
  const found = new Map<number, [number, number]>();
  beyond.forEach(({ parent }, index) =>
    found.set(parent, [found.get(parent)?.[0] ?? index, index]),
  );
  return found;
}

// Beside their parent: side by side about its angle
function besideParent(
  ring: Ring,
  inside: readonly number[],
  room: number,
): Wish[] {
  const found = broods(ring);
  return ring.map(({ parent }, index) => {
    const [first, last] = found.get(parent)!;
    const angle = inside[parent] + (index - (first + last) / 2) * room;
    return { angle, weight: 1 };
  });
}

// At the middle of their children, and one without any evenly between the next that have some
function amidChildren(
  ring: Ring,
  beyond: Ring,
  angles: readonly number[],
): Wish[] {
  const wished = [...broods(beyond)].map(([index, [first, last]]) => ({
    index,
    angle: (angles[first] + angles[last]) / 2,
  }));
  const wishes: Wish[] = [];
  wished.forEach(({ index, angle }, at) => {
    const next = wished[at + 1] ?? {
      index: wished[0].index + ring.length,
      angle: wished[0].angle + TURN,
    };
    const step = (next.angle - angle) / (next.index - index);
    for (let i = index; i < next.index; i += 1) {
      // Those after the last one that has some are before the first one too
      const rounds = Math.floor(i / ring.length);
      wishes[i - rounds * ring.length] = {
        angle: angle + (i - index) * step - rounds * TURN,
        weight: i === index ? 1 : LIGHT,
      };
    }
  });
  return wishes;
}

// How much of its room a ring needs
const fullness = (ring: Ring, radius: number) =>
  radius === 0 ? 0 : ring.length / radius;

/**
 * The angles of the nodes of each ring, whose radii are given, at least `room` apart along the ring. The fullest ring
 * is spread evenly; the others follow it, inwards and outwards
 */
export function anglesOf(
  rings: readonly Ring[],
  radii: readonly number[],
  room: number,
): number[][] {
  const full = rings.map((ring, index) => fullness(ring, radii[index]));
  const start = full.indexOf(Math.max(...full));
  const angles: number[][] = rings.map(() => [0]);
  angles[start] = rings[start].map((_, i) => (i * TURN) / rings[start].length);
  for (let i = start - 1; i >= 0; i -= 1)
    if (radii[i] > 0)
      angles[i] = settled(
        amidChildren(rings[i], rings[i + 1], angles[i + 1]),
        room / radii[i],
      );
  for (let i = start + 1; i < rings.length; i += 1)
    angles[i] = settled(
      besideParent(rings[i], angles[i - 1], room / radii[i]),
      room / radii[i],
    );
  return angles;
}
