// Where the names of a graph stand so far, and whether one more has room among them.
import {
  boxAt,
  firstFree,
  PILL,
  wholesOf,
  type Candidate,
  type Waiting,
} from "./candidates.js";
import type { Frame } from "./choice.ts";
import { BEYOND } from "../label-text.js";
import { Crowd, furthestOf, type Reach } from "./crowd.js";
import { firstOf, isThere, NEARLY, shortBefore } from "./named.js";
import type { Work } from "./parts.ts";
import type { Graph, Name, Standing, Zooms } from "./named.ts";
import { Said } from "./said.js";
import { foldsOf, isCut, offOf, type Spot, type Text } from "./spots.js";
import { shareIn } from "./swell.js";
import type { Placed } from "./through.ts";
import { Under } from "./under.js";

export interface Shown extends Placed {
  readonly it: Waiting;
  readonly candidate: Candidate;
}
interface Cut {
  readonly name: Shown;
  readonly whole: readonly Candidate[];
}

// So many times closer than whole a name that is cut may take more lines than a name does
const LATE = 16;
// So many times closer than whole one reads names, and looks less at the picture
const CLOSE = 2;

export const shownAs = (it: Waiting, candidate: Candidate): Shown => ({
  ...boxAt(it.name, candidate),
  ...{ it, candidate },
});

export class Board {
  readonly under: Under;
  // Room is made for names as their layout has it: one that is to wait needs none
  readonly #said: Said | undefined;
  /** What was found since it was last cleared, by the number of the name */
  readonly fresh = new Map<number, Standing>();
  readonly #zooms: Zooms;
  readonly #text: Text;
  readonly #frame: Frame;
  readonly #shown: Shown[] = [];
  #cut: Cut[] = [];
  #reach: Reach = furthestOf([]);

  constructor(
    { names, ways, marks, things }: Graph,
    zooms: Zooms,
    text: Text,
    frame: Frame,
  ) {
    this.#zooms = zooms;
    this.#text = text;
    this.#frame = frame;
    const beside = frame.isPills ? BEYOND : 0;
    const { phases } = zooms;
    this.under = new Under(names, ways, marks, phases, beside, things);
    this.#said = frame.isOpen ? undefined : new Said(names, text);
  }

  /** So many lines a name may cover that does not have to be there */
  get most(): number {
    return this.#frame.isPills ? PILL : Infinity;
  }

  /** The same of one that stands there: a pill has its ground whatever is under it, a plain name only over lines */
  mostUnder({ ground }: Standing): number {
    return this.#frame.isPills || ground ? this.most : 0;
  }

  /** How far the names reach that are tried */
  get reach(): Reach {
    return this.#reach;
  }

  /** A name that would be cut to what another one says, with its places in full */
  toldApart(it: Waiting): Waiting {
    return this.#said?.toldApart(it) ?? it;
  }

  /** Keeps back what a name was cut to before, for it alone. Answers whether it was free */
  hold(name: Name): boolean {
    const spot = firstOf(name);
    return !!spot && !!this.#said?.say(name, { spot });
  }

  /** It has not come to stand there again */
  release(name: Name): void {
    const spot = firstOf(name);
    if (spot) this.#said?.unsay(name, { spot });
  }

  /** To be told of all places that are tried, before they are */
  widen(all: readonly Candidate[]): void {
    const spots = all.map(({ spot }) => spot);
    this.#reach = furthestOf(spots, this.#reach);
  }

  /** How many show that are like this */
  countOf(isSo: (candidate: Candidate) => boolean): number {
    return this.#shown.filter(({ candidate }) => isSo(candidate)).length;
  }

  /** Those that show, in cells as large as the places by now need */
  crowdAt(zoom: number): Crowd<Shown> {
    const crowd = new Crowd<Shown>(zoom, this.#reach, this.#zooms.phases);
    this.#shown.forEach((name) => crowd.add(name));
    return crowd;
  }

  isSeen(name: Name, spot: Spot, zoom: number): boolean {
    const share = shareIn(this.#zooms.phases, zoom);
    const { w, h } = spot;
    return this.#frame.shows(name, { ...offOf(spot, share), w, h }, zoom);
  }

  #fits({ name }: Waiting, one: Candidate, zoom: number): boolean {
    if (this.#said?.has(name, one)) return false;
    return zoom > this.#zooms.whole || this.isSeen(name, one.spot, zoom);
  }

  #free(it: Waiting, among: readonly Candidate[], zoom: number) {
    const isClose = zoom > CLOSE * this.#zooms.whole;
    const close = isClose ? this.most : 0;
    const { index } = it;
    return firstFree({ under: this.under, index, zoom, close }, among);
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

  /** The first that has room at a zoom and closer */
  firstWith(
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

  /** Whether nothing but a name may be in the way where the graph is whole */
  mayStand(it: Waiting, one: Candidate): boolean {
    const { whole } = this.#zooms;
    return this.#fits(it, one, whole) && !!this.#free(it, [one], whole);
  }

  put(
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
    const short = shortBefore(this.fresh.get(it.index), zoom);
    this.fresh.set(it.index, { ...spot, ground, from: zoom, short });
    if (!isCut(it.name.label, spot.lines)) return;
    const whole = wholesOf(
      it.name,
      candidate,
      foldsOf(it.name.label, this.#text),
      LATE * this.#zooms.whole,
    );
    this.widen(whole);
    this.#cut.push({ name, whole });
  }

  remove(name: Shown, crowd: Crowd<Shown>): void {
    crowd.remove(name);
    this.#said?.unsay(name.it.name, name.candidate);
    this.#shown.splice(this.#shown.indexOf(name), 1);
    this.#cut = this.#cut.filter((one) => one.name !== name);
    this.fresh.delete(name.it.index);
  }

  /** Puts a name where another one is, if that can stand elsewhere where the graph is whole */
  swap(
    it: Waiting,
    candidate: Candidate,
    other: Shown,
    crowd: Crowd<Shown>,
  ): boolean {
    const { whole } = this.#zooms;
    if (isThere(other.it.name, whole)) return false;
    const mine = shownAs(it, candidate);
    crowd.remove(other);
    crowd.add(mine);
    this.#said?.unsay(other.it.name, other.candidate);
    const { candidates } = other.it;
    const next = this.firstWith(other.it, candidates, whole, crowd);
    crowd.remove(mine);
    if (!next) {
      crowd.add(other);
      this.#said?.say(other.it.name, other.candidate);
      return false;
    }
    this.remove(other, crowd);
    this.put(it, candidate, whole, crowd);
    this.put(other.it, next, whole, crowd);
    return true;
  }

  /** Writes all of those that are cut and have the room for it, once the others stand. Answers whether there are some */
  *inFull(zoom: number): Work<boolean> {
    if (this.#frame.isOpen) return false;
    const crowd = this.crowdAt(zoom);
    const left: Cut[] = [];
    for (const one of this.#cut) {
      yield;
      if (!this.#unfold(one, zoom, crowd)) left.push(one);
    }
    const isAny = left.length < this.#cut.length;
    this.#cut = left;
    return isAny;
  }

  #unfold({ name, whole }: Cut, zoom: number, crowd: Crowd<Shown>): boolean {
    const { it } = name;
    crowd.remove(name);
    const found = this.firstWith(it, whole, zoom, crowd);
    if (!found) {
      crowd.add(name);
      return false;
    }
    this.#shown.splice(this.#shown.indexOf(name), 1);
    this.put(it, found, zoom, crowd);
    return true;
  }
}
