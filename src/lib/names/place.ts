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
  type Named,
} from "./candidates.js";
import { Crowd, furthestOf, type Reach } from "./crowd.js";
import { isCut, offOf, type Spot, type Text } from "./spots.js";
import { Said } from "./said.js";
import { shareIn, type Phase } from "./swell.js";
import type { Placed } from "./through.ts";
import { Under, type Mark, type Way } from "./under.js";

export interface Name extends Named {
  readonly x: number;
  readonly y: number;
  /** Where it stood before the graph changed */
  readonly kept?: Standing | undefined;
}

/** Where a name stands and from which zoom it shows; Infinity: only where its node is singled out */
export interface Standing extends Spot {
  readonly from: number;
  readonly ground: boolean;
  /** Further away than that it is written like this: it is cut there */
  readonly short?: Standing | undefined;
}

export interface Graph {
  /** The most important first */
  readonly names: readonly Name[];
  readonly ways: readonly Way[];
  readonly marks: readonly Mark[];
}

/** Zooms, in pixels to a unit of the graph */
export interface Zooms {
  readonly far: number;
  /** Where the whole graph is seen */
  readonly whole: number;
  /** How nodes grow from the one to the other */
  readonly phases: readonly Phase[];
}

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

// From one zoom that is looked at to the next: closer than whole, where one comes just before twice and four times as
// close, and how many further away
const STEP = 1.185;
const FAR_STEPS = 4;
const NEARLY = 1 + 1e-6;
// So many times closer than whole one reads names, and looks less at the picture
const CLOSE = 2;
// How often names make way for others: more changes little, and so it does in a crowd, where it takes long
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
  #reach: Reach;
  #waiting: readonly Waiting[];
  #cut: Cut[] = [];
  readonly #text: Text;
  // Room is made for names as their layout has it: one that is to wait needs none
  readonly #said: Said | undefined;
  // The next zoom to look at
  #next = 0;

  constructor(graph: Graph, zooms: Zooms, text: Text, frame: Frame) {
    this.#graph = graph;
    this.#zooms = zooms;
    this.#frame = frame;
    this.#text = text;
    this.#under = new Under(graph.names, graph.ways, graph.marks, zooms.phases);
    const isFirst = (index: number) => index < FIRST && !frame.isOpen;
    const waiting = graph.names.flatMap((name, index) => {
      if (name.label.trim() === "") return [];
      const own = [name, index, this.#under, text, isFirst(index)] as const;
      return [{ name, index, candidates: candidatesOf(...own) }];
    });
    this.#waiting = waiting;
    this.#said = frame.isOpen ? undefined : new Said(graph.names, text);
    const all = this.#waiting.flatMap(({ candidates }) => candidates);
    this.#reach = furthestOf(all.map(({ spot }) => spot));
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
    this.#inFull(this.#zooms.whole, this.#atWhole());
    if (this.#frame.isOpen) return;
    this.#lower();
    this.#waiting.forEach((it) => this.#hide(it));
  }

  #closer(zoom: number): void {
    const crowd = new Crowd<Shown>(zoom, this.#reach, this.#zooms.phases);
    this.#shown.forEach((name) => crowd.add(name));
    this.#step(zoom, crowd);
    this.#inFull(zoom, crowd);
  }

  // Those that are cut and have the room for all of them, once the others stand
  #inFull(zoom: number, crowd: Crowd<Shown>): void {
    if (this.#frame.isOpen) return;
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
  #atWhole(): Crowd<Shown> {
    const { whole, phases } = this.#zooms;
    const crowd = new Crowd<Shown>(whole, this.#reach, phases);
    this.#step(whole, crowd);
    const rounds = this.#graph.names.length > CROWD ? 0 : ROUNDS;
    for (let round = 0; round < rounds; round += 1) {
      const before = this.#waiting.length;
      this.#waiting = this.#waiting.filter((it) => !this.#squeeze(it, crowd));
      if (this.#waiting.length === before) break;
      this.#step(whole, crowd);
    }
    return crowd;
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
    const waits = zoom > this.#zooms.whole && roomsOf(it).length > 0;
    return waits ? [] : it.candidates;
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
    this.#reach = furthestOf(
      whole.map(({ spot }) => spot),
      this.#reach,
    );
    this.#cut.push({ name, whole });
  }

  // Shows a name where one other is in the way that can stand elsewhere
  #squeeze(it: Waiting, crowd: Crowd<Shown>): boolean {
    const { whole } = this.#zooms;
    return it.candidates.some((candidate) => {
      if (!this.#fits(it, candidate, whole)) return false;
      const [other, ...more] = crowd.meeting(shownAs(it, candidate));
      if (more.length > 0) return false;
      if (!this.#free(it, [candidate], whole)) return false;
      if (other) return this.#swap(it, candidate, other, crowd);
      this.#put(it, candidate, whole, crowd);
      return true;
    });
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
    this.#shown.splice(this.#shown.indexOf(other), 1);
    this.#put(it, candidate, whole, crowd);
    this.#put(other.it, next, whole, crowd);
    return true;
  }

  // Those that show when the graph is whole may show from further away too, where they stand
  #lower(): void {
    const { far, whole, phases } = this.#zooms;
    const steps = Array.from(
      { length: FAR_STEPS },
      (_, k) => far * (whole / far) ** (k / FAR_STEPS),
    );
    const crowds = steps.map((zoom) => new Crowd(zoom, this.#reach, phases));
    this.#graph.names.forEach((name, index) => {
      const spot = this.#fresh.get(index);
      if (!spot) return;
      const box = { ...name, ...spot };
      const step = steps.findIndex(
        (zoom, k) =>
          this.#isSeen(name, spot, zoom) &&
          this.#isFree(index, spot, zoom) &&
          !crowds.slice(k).some((crowd) => crowd.meets(box) > 0),
      );
      if (step < 0) return;
      crowds.slice(step).forEach((crowd) => crowd.add(box));
      this.#fresh.set(index, { ...spot, from: steps[step] });
    });
  }

  #isFree(index: number, spot: Standing, zoom: number): boolean {
    const look = { heads: true, beyond: 0, most: 0 };
    const [last] = this.#under.until(index, [spot], zoom, look);
    return (
      last <= zoom &&
      (spot.ground || this.#under.linesUnder(index, spot, zoom, 1) === 0)
    );
  }

  // Where it stands once its node is singled out
  #hide({ name, index, candidates }: Waiting): void {
    const { whole } = this.#zooms;
    const seen = candidates.find(({ spot }) => this.#isSeen(name, spot, whole));
    const found = seen ?? candidates[0];
    if (found)
      this.#fresh.set(index, { ...found.spot, ground: true, from: Infinity });
  }
}
