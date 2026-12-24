// Places on a line that are nearest to wishes while some keep their distance from others: blocks of those that stand as
// close as they may move together (Dwyer, Marriott, Stuckey, "Fast node overlap removal", 2005, without its splits).

/** `to` stands at least `room` after `from` */
export interface Gap {
  readonly from: number;
  readonly to: number;
  readonly room: number;
}

interface Block {
  /** Where its first one stands, and the weight of all */
  at: number;
  weight: number;
  members: number[];
  /** Gaps whose `to` is in it and whose `from` was not when it was last looked */
  gaps: Gap[];
}

/** `sorted`: all numbers, each after those it keeps a distance from */
export class Spread {
  readonly #sorted: readonly number[];
  readonly #before: Gap[][];
  readonly #offset: Float64Array;
  readonly #block: Block[] = [];

  constructor(sorted: readonly number[], gaps: readonly Gap[]) {
    this.#sorted = sorted;
    this.#before = sorted.map(() => []);
    for (const gap of gaps) this.#before[gap.to].push(gap);
    this.#offset = new Float64Array(sorted.length);
  }

  #placeOf(one: number): number {
    return this.#block[one].at + this.#offset[one];
  }

  // The gap that is missed most by a block, and by how much. Those within it are met and leave the list
  #worst(block: Block): { gap: Gap; miss: number } | undefined {
    let worst: Gap | undefined;
    let miss = 1e-9;
    block.gaps = block.gaps.filter((gap) => {
      if (this.#block[gap.from] === block) return false;
      const missed = this.#placeOf(gap.from) + gap.room - this.#placeOf(gap.to);
      if (missed > miss) [worst, miss] = [gap, missed];
      return true;
    });
    return worst && { gap: worst, miss };
  }

  // Joins two blocks so that the gap is just met. The larger one takes the other in
  #join(late: Block, { from, to, room }: Gap): Block {
    const early = this.#block[from];
    const shift = this.#offset[from] + room - this.#offset[to];
    const weight = early.weight + late.weight;
    const at =
      (early.at * early.weight + (late.at - shift) * late.weight) / weight;
    const [into, other, by] =
      early.members.length >= late.members.length
        ? [early, late, shift]
        : [late, early, -shift];
    for (const one of other.members) {
      this.#offset[one] += by;
      this.#block[one] = into;
      into.members.push(one);
    }
    for (const gap of other.gaps) into.gaps.push(gap);
    into.weight = weight;
    into.at = into === early ? at : at + shift;
    return into;
  }

  /** The places nearest to these */
  to(wishes: ArrayLike<number>, weights: ArrayLike<number>): Float64Array {
    this.#offset.fill(0);
    for (const one of this.#sorted) {
      let block: Block = {
        at: wishes[one],
        weight: weights[one],
        members: [one],
        gaps: [...this.#before[one]],
      };
      this.#block[one] = block;
      for (let worst = this.#worst(block); worst; worst = this.#worst(block))
        block = this.#join(block, worst.gap);
    }
    return Float64Array.from(this.#offset, (_, one) => this.#placeOf(one));
  }
}
