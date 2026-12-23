// Which names show at which zoom, and on which side of its node each stands. All of that is found once: while the view
// moves a name keeps its place, and shows from one zoom on, so nothing jumps or flickers.
import type { Frame } from "./choice.ts";
import {
  boxAt,
  candidatesOf,
  firstFree,
  isLike,
  wholesOf,
  type Candidate,
} from "./candidates.js";
import { isClear, showFromAway } from "./away.js";
import { Crowd, furthestOf, type Reach } from "./crowd.js";
import type { Graph, Name, Standing, Zooms } from "./named.ts";
import { givesWay } from "./named.js";
import { isCut, offOf, type Spot, type Text } from "./spots.js";
import { Said } from "./said.js";
import { shareIn } from "./swell.js";
import type { Placed } from "./through.ts";
import { Under } from "./under.js";

interface Waiting {
  readonly index: number;
  readonly name: Name;
  readonly candidates: readonly Candidate[];
}
interface Shown extends Placed {
  readonly it: Waiting;
  readonly candidate: Candidate;
}
interface Cut {
  readonly name: Shown;
  readonly whole: readonly Candidate[];
}

// From one zoom that is looked at to the next, closer than whole: one comes just before twice and four times as close
const STEP = 1.185;
const NEARLY = 1 + 1e-6;
// So many times closer than whole one reads names, and looks less at the picture
const CLOSE = 2;
// So much closer a name that has found no place where its layout has left room takes any other
const LATE = 4;
// And so much closer it takes one over the heads of arrows
const OVER_HEADS = 8;
// How often names make way for others: more changes little, and so it does in a crowd, where it takes long and only those
// have others make way that are named in any case
const ROUNDS = 3;
const CROWD = 400;
// So many of the most important names are tried at every side, whatever room the layout has left
const FIRST = 200;

const shownAs = (it: Waiting, candidate: Candidate): Shown => ({
  ...boxAt(it.name, candidate),
  ...{ it, candidate },
});

// Those that the layout has left for it
const roomsOf = ({ candidates }: Waiting) =>
  candidates.filter(({ promised }) => promised);

const byIndex = (a: Waiting, b: Waiting) => a.index - b.index;

/**
 * Places the names of a graph, by their number: at first those that show when it is whole, and closer ones only when the
 * view comes so close. Those that are found later stand where they would if all were found at once
 */
export class Placing {
  readonly #graph: Graph;
  readonly #zooms: Zooms;
  readonly #under: Under;
  readonly #frame: Frame;
  readonly #shown: Shown[] = [];
  // By the number of their name
  readonly #fresh = new Map<number, Standing>();
  #reach: Reach = furthestOf([]);
  #waiting: readonly Waiting[];
  #cut: Cut[] = [];
  readonly #text: Text;
  // Room is made for names as their layout has it: one that is to wait needs none
  readonly #said: Said | undefined;
  // So many of the first may stand anywhere, though their layout has left room for them
  #opened = 0;
  // The next zoom to look at
  #next = 0;

  constructor(graph: Graph, zooms: Zooms, text: Text, frame: Frame) {
    this.#graph = graph;
    this.#zooms = zooms;
    this.#frame = frame;
    this.#text = text;
    this.#under = new Under(graph.names, graph.ways, graph.marks, zooms.phases);
    const isFirst = (index: number) => index < FIRST && !frame.isOpen;
    this.#waiting = graph.names.flatMap((name, index) => {
      if (name.label.trim() === "" || frame.isLeftOut?.(name)) return [];
      const own = [name, index, this.#under, text, isFirst(index)] as const;
      return [{ name, index, candidates: candidatesOf(...own) }];
    });
    this.#said = frame.isOpen ? undefined : new Said(graph.names, text);
    this.#widen(this.#waiting.flatMap(({ candidates }) => candidates));
  }

  #widen(all: readonly Candidate[]): void {
    const spots = all.map(({ spot }) => spot);
    this.#reach = furthestOf(spots, this.#reach);
  }

  /** Finds the names that show at a zoom or further away, and answers with those that it had not found before */
  to(zoom: number): ReadonlyMap<number, Standing> {
    this.#fresh.clear();
    if (this.#next === 0) this.#begin();
    for (; this.#next <= zoom * NEARLY; this.#next *= STEP)
      this.#closer(this.#next);
    return this.#fresh;
  }

  #begin(): void {
    this.#next = this.#zooms.whole * STEP;
    this.#atWhole();
    this.#inFull(this.#zooms.whole);
    if (this.#frame.isOpen) return;
    const { names } = this.#graph;
    showFromAway(names, this.#fresh, this.#zooms, this.#reach, this.#isFree);
    this.#waiting.forEach((it) => this.#hide(it));
  }

  #closer(zoom: number): void {
    if (zoom > LATE * this.#zooms.whole) this.#anyPlace();
    this.#step(zoom, this.#crowdAt(zoom));
    this.#inFull(zoom);
  }

  // Those that show, in cells as large as the places by now need
  #crowdAt(zoom: number): Crowd<Shown> {
    const crowd = new Crowd<Shown>(zoom, this.#reach, this.#zooms.phases);
    this.#shown.forEach((name) => crowd.add(name));
    return crowd;
  }

  // As one that is named in any case: with lines and arrows on all sides it would have no name at any zoom. Only so many
  // at each step, as it takes long
  #anyPlace(): void {
    const from = this.#opened;
    this.#opened += FIRST;
    this.#waiting = this.#waiting.map((it) => {
      if (it.index < from || it.index >= this.#opened) return it;
      const free = { ...it.name, room: undefined, marked: true };
      const all = candidatesOf(free, it.index, this.#under, this.#text, true);
      this.#widen(all);
      const late = OVER_HEADS * this.#zooms.whole;
      const others = all.map((one) =>
        one.look.heads ? one : { ...one, taken: late },
      );
      return { ...it, candidates: [...it.candidates, ...others] };
    });
  }

  // Those that are cut and have the room for all of them, once the others stand
  #inFull(zoom: number): void {
    if (this.#frame.isOpen) return;
    const crowd = this.#crowdAt(zoom);
    this.#cut = this.#cut.filter((one) => !this.#unfold(one, zoom, crowd));
  }

  // Writes all of a name that is cut, where it stands, once that has the room
  #unfold({ name, whole }: Cut, zoom: number, crowd: Crowd<Shown>): boolean {
    const { it } = name;
    crowd.remove(name);
    const found = this.#firstWith(it, whole, zoom, crowd);
    if (!found) {
      crowd.add(name);
      return false;
    }
    this.#shown.splice(this.#shown.indexOf(name), 1);
    this.#put(it, found, zoom, crowd);
    return true;
  }

  // The picture that is seen first: here names make way for each other
  #atWhole(): void {
    const { whole } = this.#zooms;
    const crowd = this.#crowdAt(whole);
    this.#step(whole, crowd);
    const isCrowd = this.#graph.names.length > CROWD;
    const waits = (it: Waiting) =>
      (isCrowd && !it.name.marked) ||
      (!this.#squeeze(it, crowd) && !this.#oust(it, crowd));
    for (let round = 0; round < ROUNDS; round += 1) {
      const before = this.#waiting;
      // Those that have to give way come back into it
      this.#waiting = [];
      const left = before.filter(waits);
      this.#waiting = [...left, ...this.#waiting].sort(byIndex);
      if (left.length === before.length) break;
      this.#step(whole, crowd);
    }
  }

  // First those that stood somewhere before, then those that the layout has left room for, then the others
  #step(zoom: number, crowd: Crowd<Shown>): void {
    this.#waiting = this.#said?.toldApart(this.#waiting) ?? this.#waiting;
    const show = (among: (it: Waiting) => readonly Candidate[]) => {
      this.#waiting = this.#waiting.filter((it) => {
        const found = this.#firstWith(it, among(it), zoom, crowd);
        if (found) this.#put(it, found, zoom, crowd);
        return !found;
      });
    };
    show((it) => this.#keptOf(it, zoom));
    show(roomsOf);
    show((it) => this.#wanted(it, zoom));
  }

  #keptOf({ name: { kept }, candidates }: Waiting, zoom: number) {
    const before = kept?.short ?? kept;
    if (!before || before.from > zoom * NEARLY) return [];
    return candidates.filter((one) => isLike(one, before));
  }

  // Closer than whole a name waits for the room that the layout has left
  #wanted(it: Waiting, zoom: number): readonly Candidate[] {
    const waits = zoom > this.#zooms.whole && it.index >= this.#opened;
    return waits && roomsOf(it).length > 0 ? [] : it.candidates;
  }

  #free(it: Waiting, among: readonly Candidate[], zoom: number) {
    const isClose = zoom > CLOSE * this.#zooms.whole;
    const { index } = it;
    return firstFree({ under: this.#under, index, zoom, isClose }, among);
  }

  // The first that has room at a zoom and closer
  #firstWith(
    it: Waiting,
    among: readonly Candidate[],
    zoom: number,
    crowd: Crowd<Shown>,
  ): Candidate | undefined {
    const open = among.filter(
      (one) =>
        one.taken <= zoom * NEARLY &&
        this.#fits(it, one, zoom) &&
        !this.#isTaken(it, one, zoom, crowd),
    );
    return this.#free(it, open, zoom);
  }

  // Closer than whole no name goes away any more: where one is in the way it is so until it has moved off
  #isTaken(
    it: Waiting,
    one: Candidate,
    zoom: number,
    crowd: Crowd<Shown>,
  ): boolean {
    const last = crowd.meets(boxAt(it.name, one));
    if (zoom > this.#zooms.whole) one.taken = Math.max(one.taken, last);
    return last > 0;
  }

  #fits({ name }: Waiting, one: Candidate, zoom: number): boolean {
    if (this.#said?.has(name, one)) return false;
    return zoom > this.#zooms.whole || this.#isSeen(name, one.spot, zoom);
  }

  #isSeen(name: Name, spot: Spot, zoom: number): boolean {
    const share = shareIn(this.#zooms.phases, zoom);
    const { w, h } = spot;
    return this.#frame.shows(name, { ...offOf(spot, share), w, h }, zoom);
  }

  #put(
    it: Waiting,
    candidate: Candidate,
    zoom: number,
    crowd: Crowd<Shown>,
  ): void {
    const name = shownAs(it, candidate);
    crowd.add(name);
    this.#shown.push(name);
    this.#said?.say(it.name, candidate);
    const { spot, look, cut } = candidate;
    const ground = cut > 0 || !look.heads;
    this.#fresh.set(it.index, { ...spot, ground, from: zoom });
    if (!isCut(it.name.label, spot.lines)) return;
    const whole = wholesOf(it.name, candidate, this.#text);
    this.#widen(whole);
    this.#cut.push({ name, whole });
  }

  // Whether nothing but a name may be in the way where the graph is whole
  #mayStand(it: Waiting, one: Candidate): boolean {
    const { whole } = this.#zooms;
    return this.#fits(it, one, whole) && !!this.#free(it, [one], whole);
  }

  // Shows a name where one other is in the way that can stand elsewhere
  #squeeze(it: Waiting, crowd: Crowd<Shown>): boolean {
    return it.candidates.some((candidate) => {
      const [other, ...more] = crowd.meeting(shownAs(it, candidate));
      if (more.length > 0 || !this.#mayStand(it, candidate)) return false;
      if (other) return this.#swap(it, candidate, other, crowd);
      this.#put(it, candidate, this.#zooms.whole, crowd);
      return true;
    });
  }

  // Shows a name where only such are in the way that count for less. They wait then, or find another place
  #oust(it: Waiting, crowd: Crowd<Shown>): boolean {
    const goes = ({ it: { name } }: Shown) => givesWay(name, it.name);
    return it.candidates.some((candidate) => {
      const others = crowd.meeting(shownAs(it, candidate));
      if (!others.every(goes) || !this.#mayStand(it, candidate)) return false;
      others.forEach((other) => this.#remove(other, crowd));
      this.#waiting = [...this.#waiting, ...others.map((other) => other.it)];
      this.#put(it, candidate, this.#zooms.whole, crowd);
      return true;
    });
  }

  #remove(name: Shown, crowd: Crowd<Shown>): void {
    crowd.remove(name);
    this.#said?.say(name.it.name, name.candidate, false);
    this.#shown.splice(this.#shown.indexOf(name), 1);
    this.#cut = this.#cut.filter((one) => one.name !== name);
    this.#fresh.delete(name.it.index);
  }

  #swap(
    it: Waiting,
    candidate: Candidate,
    other: Shown,
    crowd: Crowd<Shown>,
  ): boolean {
    if (other.it.name.kept) return false;
    const { whole } = this.#zooms;
    const mine = shownAs(it, candidate);
    crowd.remove(other);
    crowd.add(mine);
    this.#said?.say(other.it.name, other.candidate, false);
    const { candidates } = other.it;
    const next = this.#firstWith(other.it, candidates, whole, crowd);
    crowd.remove(mine);
    if (!next) {
      crowd.add(other);
      this.#said?.say(other.it.name, other.candidate);
      return false;
    }
    this.#remove(other, crowd);
    this.#put(it, candidate, whole, crowd);
    this.#put(other.it, next, whole, crowd);
    return true;
  }

  readonly #isFree = (index: number, spot: Standing, zoom: number) =>
    this.#isSeen(this.#graph.names[index], spot, zoom) &&
    isClear(this.#under, index, spot, zoom);

  // Where it stands once its node is singled out
  #hide({ name, index, candidates }: Waiting): void {
    const { whole } = this.#zooms;
    const isSeen = ({ spot }: Candidate) => this.#isSeen(name, spot, whole);
    const found = candidates.find(isSeen) ?? candidates[0];
    if (found)
      this.#fresh.set(index, { ...found.spot, ground: true, from: Infinity });
  }
}
