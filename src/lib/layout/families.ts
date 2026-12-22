// Where the nodes of rings stand so that children are beside their parent. The numbers of a ring go round it in its
// order, as angles; they may be beyond a full turn, but the last is less than one from the first.

/** A node of a ring, and the number of its parent in the ring inside it; none has one in the first ring */
export interface Member {
  readonly id: string;
  readonly parent: number;
}
export type Ring = readonly Member[];

const TURN = 2 * Math.PI;

// Neighbours that stand as close as they may, by the angle that the first of them would have at the start of the ring
interface Block {
  readonly angle: number;
  readonly count: number;
}

const joined = (a: Block, b: Block): Block => {
  const count = a.count + b.count;
  return { angle: (a.angle * a.count + b.angle * b.count) / count, count };
};

// The angles that are together closest to the wishes and at least `room` apart, by least squares: those that would come
// too close stand side by side about the mean of what they want (pool adjacent violators)
function parted(wishes: readonly number[], room: number): number[] {
  const blocks: Block[] = [];
  wishes.forEach((angle, index) => {
    let block: Block = { angle: angle - index * room, count: 1 };
    while (blocks.length > 0 && blocks[blocks.length - 1].angle > block.angle)
      block = joined(blocks.pop()!, block);
    blocks.push(block);
  });
  return blocks
    .flatMap(({ angle, count }) => Array.from({ length: count }, () => angle))
    .map((angle, index) => angle + index * room);
}

// The same round the ring: of three rounds the one in the middle has its neighbours on both sides
function settled(wishes: readonly number[], room: number): number[] {
  const rounds = [-TURN, 0, TURN].flatMap((turn) =>
    wishes.map((angle) => angle + turn),
  );
  return parted(rounds, room).slice(wishes.length, 2 * wishes.length);
}

// Each node beside its parent: the children of one side by side about its angle
function besideParent(
  ring: Ring,
  inside: readonly number[],
  room: number,
): number[] {
  // The first and the last child of each, by their number in the ring
  const broods = new Map<number, [number, number]>();
  ring.forEach(({ parent }, index) =>
    broods.set(parent, [broods.get(parent)?.[0] ?? index, index]),
  );
  return ring.map(({ parent }, index) => {
    const [first, last] = broods.get(parent)!;
    return inside[parent] + (index - (first + last) / 2) * room;
  });
}

/**
 * The angles of the nodes of each ring, whose radii are given, at least `room` apart along the ring. The first ring that
 * goes round is spread evenly and the others follow it outwards: what is opened far out turns nothing further in
 */
export function anglesOf(
  rings: readonly Ring[],
  radii: readonly number[],
  room: number,
): number[][] {
  const angles: number[][] = [];
  rings.forEach((ring, index) => {
    const least = room / radii[index];
    angles.push(
      index === 0 || radii[index - 1] === 0
        ? ring.map((_, i) => (i * TURN) / ring.length)
        : settled(besideParent(ring, angles[index - 1], least), least),
    );
  });
  return angles;
}
