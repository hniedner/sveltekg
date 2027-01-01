// Which names show at which zoom, and on which side of its node each stands. All of that is found once: while the view
// moves a name keeps its place, and shows from one zoom on, so nothing jumps or flickers.
import { isClear, showFromAway } from "./away.js";
import { Board, shownAs, type Shown } from "./board.js";
import {
  candidatesOf,
  coversAny,
  freeSpots,
  groundsOf,
  isOnGround,
  NEAR_GROUND,
  pillsOf,
  placeBefore,
  withPills,
  type Candidate,
  type Waiting,
} from "./candidates.js";
import type { Frame } from "./choice.ts";
import type { Crowd } from "./crowd.ts";
import { firstOf, givesWay, isThere, NEARLY } from "./named.js";
import type { Graph, Name, Standing, Zooms } from "./named.ts";
import type { Work } from "./parts.ts";
import type { Spot, Text } from "./spots.ts";

// From one zoom that is looked at to the next, closer than whole: one comes just before twice and four times as close
const STEP = 1.185;
// The first of them: a name that had no room at the edge of the whole graph may have it as soon as the view is elsewhere
const NEXT = 1.01;
// So much closer a name that has found no place where its layout has left room takes another one over few lines at most:
// where lines run through that room, views from here on would else have next to no names
const SOON = 2;
// So much closer it takes any other
const LATE = 4;
// And so much closer it takes one over the heads of arrows
const OVER_HEADS = 8;
// How often names make way for others: more changes little, and so it does in a crowd, where it takes long and only those
// have others make way that are named in any case
const ROUNDS = 3;
const CROWD = 400;
// How often names are placed once more after some came to stand in full. What comes to do so after the last time stays
const MORE = 3;
// So many of those that find no free ground stand over lines instead, in a graph of any size: so nothing jumps as it grows
const ON_GROUNDS = 12;
// So many of the most important names are tried at every side, whatever room the layout has left
const FIRST = 200;

// Those that the layout has left for it
const roomsOf = ({ candidates }: Waiting) =>
  candidates.filter(({ promised }) => promised);

const byIndex = (a: Waiting, b: Waiting) => a.index - b.index;

/**
 * Places the names of a graph, by their number: at first those that show when it is whole, and closer ones only when the
 * view comes so close. Those that are found later stand where they would if all were found at once. As it takes long in a
 * large graph it is done in small parts: it yields after each name that it has tried
 */
export class Placing {
  readonly #graph: Graph;
  readonly #zooms: Zooms;
  readonly #text: Text;
  readonly #frame: Frame;
  readonly #board: Board;
  #waiting: readonly Waiting[] = [];
  // Where names may stand on pills, by the number of the name
  readonly #pills = new Map<number, readonly Candidate[]>();
  // Where names may stand that wait no longer, by the number of the name
  readonly #near = new Map<number, readonly Candidate[]>();
  // So many of the first may stand anywhere, though their layout has left room for them
  #opened = 0;
  // The next zoom to look at
  #next = 0;

  constructor(graph: Graph, zooms: Zooms, text: Text, frame: Frame) {
    this.#graph = graph;
    this.#zooms = zooms;
    this.#text = text;
    this.#frame = frame;
    this.#board = new Board(graph, zooms, text, frame);
  }

  /** Finds the names that show at a zoom or further away, and answers with those that it had not found before */
  *to(zoom: number): Work<ReadonlyMap<number, Standing>> {
    this.#board.fresh.clear();
    if (this.#next === 0) yield* this.#begin();
    for (; this.#next <= zoom * NEARLY; this.#next *= STEP)
      yield* this.#closer(this.#next);
    return this.#board.fresh;
  }

  /** Where a label has free ground at a node at a zoom, all of it, whatever other names there are */
  freeFor(
    index: number,
    label: string,
    zoom: number,
    text: Text,
  ): readonly Spot[] {
    const asked = { under: this.#board.under, index, zoom, close: 0 };
    return freeSpots({ ...this.#graph.names[index], label }, asked, text);
  }

  *#begin(): Work {
    const { whole } = this.#zooms;
    yield* this.#read();
    yield* this.#atWhole();
    // A name that comes to stand in full may be narrower than it was cut, which leaves more free for the others
    for (let i = 0; (yield* this.#board.inFull(whole)) && i < MORE; i += 1)
      yield* this.#atWhole();
    this.#next = whole * NEXT;
    if (this.#frame.isOpen) return;
    yield* this.#onGrounds(whole);
    const { names } = this.#graph;
    const { fresh, reach } = this.#board;
    yield* showFromAway(names, fresh, this.#zooms, reach, this.#isFree);
    this.#waiting.forEach((it) => this.#hide(it));
  }

  *#read(): Work {
    const { under } = this.#board;
    const waiting: Waiting[] = [];
    for (const [index, name] of this.#graph.names.entries()) {
      yield;
      if (this.#isNameless(name)) continue;
      const isFirst = index < FIRST && !this.#frame.isOpen;
      const plain = candidatesOf(name, index, under, this.#text, isFirst);
      const candidates = coversAny(name)
        ? withPills(plain, this.#pillsOf({ name, index }))
        : plain;
      this.#board.widen(candidates);
      waiting.push({ name, index, candidates });
    }
    this.#waiting = waiting;
  }

  #isNameless(name: Name): boolean {
    return name.label.trim() === "" || !!this.#frame.isLeftOut?.(name);
  }

  *#closer(zoom: number): Work {
    if (zoom > SOON * this.#zooms.whole) this.#nearPlace();
    if (zoom > LATE * this.#zooms.whole) this.#anyPlace();
    const crowd = this.#board.crowdAt(zoom);
    yield* this.#step(zoom, crowd);
    yield* this.#onPills(zoom, crowd);
    yield* this.#board.inFull(zoom);
  }

  // Only so many at each step, as below. On pills they need not wait
  #nearPlace(): void {
    if (this.#frame.isPills) return;
    const isNext = ({ index }: Waiting) => !this.#near.has(index);
    for (const it of this.#waiting.filter(isNext).slice(0, FIRST)) {
      const all =
        roomsOf(it).length > 0
          ? groundsOf(it.name, this.#text, NEAR_GROUND)
          : [];
      this.#board.widen(all);
      this.#near.set(it.index, all);
    }
  }

  // As one that is named in any case: with lines and arrows on all sides it would have no name at any zoom. Only so many
  // at each step, as it takes long
  #anyPlace(): void {
    const from = this.#opened;
    this.#opened += FIRST;
    this.#waiting = this.#waiting.map((it) => {
      if (it.index < from || it.index >= this.#opened) return it;
      const all = this.#anyOf(it);
      this.#board.widen(all);
      const late = OVER_HEADS * this.#zooms.whole;
      const others = all.map((one) =>
        one.look.heads ? one : { ...one, taken: late },
      );
      return { ...it, candidates: [...it.candidates, ...others] };
    });
  }

  #anyOf({ name, index }: Waiting): Candidate[] {
    const free = { ...name, room: undefined, marked: true };
    const { under } = this.#board;
    return this.#frame.isPills && !name.marked
      ? pillsOf(free, index, under, this.#text)
      : candidatesOf(free, index, under, this.#text, true);
  }

  // None where names do not stand on pills
  #pillsOf({ name, index }: Pick<Waiting, "name" | "index">) {
    if (!this.#frame.isPills) return [];
    const { under } = this.#board;
    const all =
      this.#pills.get(index) ?? pillsOf(name, index, under, this.#text);
    this.#pills.set(index, all);
    return all;
  }

  // Those that have found no free ground
  *#onPills(zoom: number, crowd: Crowd<Shown>): Work {
    if (this.#frame.isPills)
      yield* this.#show((it) => this.#pillsOf(it), zoom, crowd);
  }

  // The most important of those that are left out where the graph is whole may each cover a few lines
  *#onGrounds(whole: number): Work {
    if (this.#frame.isPills) return;
    const { fresh } = this.#board;
    const most = fresh.size + ON_GROUNDS - this.#board.countOf(isOnGround);
    const among = ({ name, index }: Waiting) =>
      index < FIRST && fresh.size < most ? groundsOf(name, this.#text) : [];
    this.#board.widen(this.#waiting.flatMap(among));
    yield* this.#show(among, whole, this.#board.crowdAt(whole));
  }

  // The picture that is seen first: here names make way for each other
  *#atWhole(): Work {
    const { whole } = this.#zooms;
    const crowd = this.#board.crowdAt(whole);
    yield* this.#step(whole, crowd);
    for (let round = 0; round < ROUNDS; round += 1) {
      const before = this.#waiting;
      const stuck = yield* this.#makeWay(before, crowd);
      // Those that have made way for others are in it by now
      this.#waiting = [...stuck, ...this.#waiting].sort(byIndex);
      if (stuck.length === before.length) break;
      yield* this.#step(whole, crowd);
    }
    yield* this.#onPills(whole, crowd);
  }

  // Answers with those that others do not make way for
  *#makeWay(before: readonly Waiting[], crowd: Crowd<Shown>): Work<Waiting[]> {
    const isCrowd = this.#graph.names.length > CROWD;
    const goes = (it: Waiting) =>
      (!isCrowd || it.name.marked) &&
      (this.#squeeze(it, crowd) || this.#oust(it, crowd));
    // Those that have to make way come back into it
    this.#waiting = [];
    const stuck: Waiting[] = [];
    for (const it of before) {
      yield;
      if (!goes(it)) stuck.push(it);
    }
    return stuck;
  }

  // First those that stood somewhere before, then those that the layout has left room for, then the others
  *#step(zoom: number, crowd: Crowd<Shown>): Work {
    yield* this.#showKept(zoom, crowd);
    yield* this.#show(roomsOf, zoom, crowd);
    yield* this.#show((it) => this.#wanted(it, zoom), zoom, crowd);
  }

  // In their order. But what one was cut to is kept back for it: else one in full that comes before it takes that as well,
  // as what it would be cut to itself
  *#showKept(zoom: number, crowd: Crowd<Shown>): Work {
    const held = this.#waiting.filter(
      ({ name }) => isThere(name, zoom) && this.#board.hold(name),
    );
    yield* this.#show((it) => this.#keptOf(it, zoom), zoom, crowd);
    const left = new Set(this.#waiting.map(({ index }) => index));
    for (const { name, index } of held)
      if (left.has(index)) this.#board.release(name);
  }

  *#show(
    among: (it: Waiting) => readonly Candidate[],
    zoom: number,
    crowd: Crowd<Shown>,
  ): Work {
    const left: Waiting[] = [];
    for (const one of this.#waiting) {
      // To look for the place it had takes time too
      if (one.name.kept) yield;
      if (among(one).length === 0) {
        left.push(one);
        continue;
      }
      yield;
      // Those that have just been shown count too
      const it = this.#board.toldApart(one);
      const found = this.#board.firstWith(it, among(it), zoom, crowd);
      if (found) this.#board.put(it, found, zoom, crowd);
      else left.push(it);
    }
    this.#waiting = left;
  }

  #keptOf(it: Waiting, zoom: number) {
    const { name } = it;
    const before = firstOf(name);
    if (!before || !isThere(name, zoom)) return [];
    const near = this.#near.get(it.index) ?? [];
    const candidates = [...it.candidates, ...near, ...this.#lastOf(it, before)];
    return placeBefore(name, candidates, before, this.#text);
  }

  // Where a name may have stood that found no free ground. Many more may have stood on pills
  #lastOf(it: Waiting, { ground }: Standing): readonly Candidate[] {
    if (this.#frame.isPills || !ground) return this.#pillsOf(it);
    const isFull = this.#board.countOf(isOnGround) >= ON_GROUNDS;
    return isFull ? [] : groundsOf(it.name, this.#text);
  }

  // Closer than whole a name waits for the room that the layout has left, for a while
  #wanted(it: Waiting, zoom: number): readonly Candidate[] {
    const waits = zoom > this.#zooms.whole && it.index >= this.#opened;
    return waits && roomsOf(it).length > 0
      ? (this.#near.get(it.index) ?? [])
      : it.candidates;
  }

  // Shows a name where one other is in the way that can stand elsewhere
  #squeeze(it: Waiting, crowd: Crowd<Shown>): boolean {
    return it.candidates.some((candidate) => {
      const [other, ...more] = crowd.meeting(shownAs(it, candidate));
      if (more.length > 0 || !this.#board.mayStand(it, candidate)) return false;
      if (other) return this.#board.swap(it, candidate, other, crowd);
      this.#board.put(it, candidate, this.#zooms.whole, crowd);
      return true;
    });
  }

  // Shows a name where only such are in the way that count for less. They wait then, or find another place
  #oust(it: Waiting, crowd: Crowd<Shown>): boolean {
    const { whole } = this.#zooms;
    const goes = (other: Shown) => givesWay(other.it.name, it.name, whole);
    return it.candidates.some((candidate) => {
      const others = crowd.meeting(shownAs(it, candidate));
      if (!others.every(goes) || !this.#board.mayStand(it, candidate))
        return false;
      others.forEach((other) => this.#board.remove(other, crowd));
      this.#waiting = [...this.#waiting, ...others.map((other) => other.it)];
      this.#board.put(it, candidate, whole, crowd);
      return true;
    });
  }

  readonly #isFree = (index: number, spot: Standing, zoom: number) =>
    this.#board.isSeen(this.#graph.names[index], spot, zoom) &&
    isClear(this.#board.under, index, spot, zoom, this.#board.mostUnder(spot));

  // Where it stands once its node is singled out
  #hide({ name, index, candidates }: Waiting): void {
    const { whole } = this.#zooms;
    const isSeen = ({ spot }: Candidate) =>
      this.#board.isSeen(name, spot, whole);
    const { spot } = candidates.find(isSeen) ?? candidates[0];
    this.#board.fresh.set(index, { ...spot, ground: true, from: Infinity });
  }
}
