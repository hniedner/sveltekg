// When the names of a drawing are chosen, and when they are chosen anew. In a large graph that takes longer than a frame
// may: it is done in parts then, and what was chosen before is there to be seen until all is done.
import type { Naming } from "../layout/naming.ts";
import { lettersAt } from "../legible.js";
import type { End } from "../room.ts";
import {
  ANY,
  choose,
  endAt,
  endsOf,
  frameIn,
  isNone,
  NOTHING,
  shownOf,
  SURE,
  type Choice,
  type Frame,
  type Movement,
  type Parts,
} from "./choice.js";
import { readGraph } from "./graph.js";
import { NEARLY } from "./named.js";
import type { Standing } from "./named.ts";
import { doPart, finished, type Work } from "./parts.js";
import type { Spot, Text } from "./spots.ts";

// The names are chosen anew where the whole graph is drawn so many times larger or smaller, as in another window
const OTHER = 1.25;
// For so many nodes it is done at once, within a frame. For more it goes on for so many milliseconds at a time
export const AT_ONCE = 150;
const PART = 12;

const BY_EDGES: Naming = {
  order: [],
  ranks: new Map(),
  parents: new Map(),
};

// The work that is on its way
interface Next {
  readonly work: Work;
  /** The zoom at which the graph is whole; 0 where nothing is chosen anew, but only what shows closer is looked for */
  readonly anew: number;
}

const isOther = (a: number, b: number) => a > b * OTHER || b > a * OTHER;

export class Chooser {
  readonly #parts: Parts;
  readonly #textIn: () => Text;
  // Something other than the size of the view has changed since the names were chosen: then they stay near where they stand.
  // For another size they are chosen without regard to the last one, which may have had room for fewer: a name may then
  // change its side, but one that a smaller view has left out is there again
  #isKept = false;
  // The size of the view that they were chosen for
  #size = "";
  // And the one that they were last asked for: in a large graph it takes a while until they are chosen
  #asked = "";
  // Whether the view of the whole graph had edges for them then
  #isFramed = true;
  #choice = NOTHING;
  #isStale = true;
  #next: Next | undefined;
  // Room is made for the names of a graph just before they are placed
  #read: Choice["read"];
  #movement: Movement = { arrived: true };
  #naming = BY_EDGES;
  // Until the nodes that settle are where they belong
  #isHidden = false;
  // Until it is known how large the whole graph is seen, which `ends` is asked for
  #isUnseen = false;
  // The zoom that was asked for last
  #zoom = 0;

  constructor(parts: Parts, textIn: () => Text) {
    this.#parts = parts;
    this.#textIn = textIn;
  }

  /** Answers with what brings back those that are chosen now, and what is still to be done for them */
  keep(): () => void {
    const before = [this.#choice, this.#isStale, this.#next] as const;
    const asked = [this.#isKept, this.#size, this.#asked] as const;
    const isFramed = this.#isFramed;
    return () => {
      [this.#isKept, this.#size, this.#asked] = asked;
      this.#isFramed = isFramed;
      [this.#choice, this.#isStale, this.#next] = before;
      this.#read = undefined;
    };
  }

  /** Texts may be as wide as before word by word and yet be others: all is chosen anew then, whatever else is the same */
  forget(): void {
    this.#choice = { ...this.#choice, by: undefined };
    this.changed();
  }

  /** What is drawn is another than before, and not only its size */
  changed(): void {
    this.#isKept = true;
    this.stale();
  }

  stale(): void {
    this.#isStale = true;
    this.#next = this.#read = undefined;
  }

  /** The size of the view is at rest: names that were chosen for another one are chosen anew when they are next asked for */
  rest(): void {
    if (this.#asked !== "" && this.#asked !== this.#sidesNow()) this.stale();
  }

  get isStale(): boolean {
    return this.#isStale;
  }

  /** Whether the nodes are at their places */
  get areThere(): boolean {
    return this.#movement.arrived;
  }

  moved(now: Movement): void {
    this.#movement = now;
    this.#naming = now.naming ?? this.#naming;
    this.changed();
    if (now.anew) [this.#choice, this.#isUnseen] = [NOTHING, true];
    this.#isHidden ||= now.settling === true;
  }

  /**
   * Those chosen before go along while the nodes move. Answers whether all is done: `go` is to be called until it is.
   * `isAll`: all is to be done now
   */
  refresh(zoom: number, isAll = false): boolean {
    const { ratio } = this.#parts.sigma.getCamera();
    return this.#refresh(zoom, ratio, isAll);
  }

  /**
   * Goes on with it, and answers whether all is done. In a page that is hidden the browser lets the timer that calls this
   * run seldom: the choice then goes on slowly, or is done as soon as the page is seen again. The names before stay until
   * then, and a picture that is asked for meanwhile has all of them, as `refresh` does the rest at once for it
   */
  go(most = PART): boolean {
    if (this.#next && !doPart(this.#next.work, most)) return false;
    this.#next = undefined;
    return true;
  }

  /**
   * How far the names reach that would show in a view that has room for them; none while the nodes are on their way.
   * `isAgain`: only of those in one column that show in any case
   */
  ends(whole: number, isAgain = false): End[] {
    const read = this.#read;
    // Those that are drawn then fit into the view
    this.stale();
    this.#isUnseen = false;
    if (isAgain) this.#read = read;
    if (this.#isRoomless(isAgain)) return [];
    const choice = finished(this.#chosen(whole, isAgain ? SURE : ANY));
    this.#read = choice.read;
    return endsOf(choice);
  }

  #isRoomless(isAgain: boolean): boolean {
    return !this.#movement.arrived || isNone(this.#naming, isAgain);
  }

  /**
   * How far the names of some nodes reach that show at a zoom, at which the camera has this ratio: of a large graph those
   * that are chosen by now. None while the nodes are on their way
   */
  reach(keys: readonly string[], zoom: number, ratio: number): End[] {
    if (this.#isAtOnce()) this.#refresh(zoom, ratio);
    if (!this.#movement.arrived || this.#isHidden) return [];
    const letters = lettersAt(this.#choice.letters, ratio);
    const share = this.#parts.share(ratio) / letters;
    const isShown = this.#shownAt(zoom, ratio, letters);
    return keys.flatMap((key) => {
      const kept = this.placed.get(key);
      const spot = kept && shownOf(kept, isShown);
      const node = this.#parts.sigma.getGraph().getNodeAttributes(key);
      return spot ? endAt(node, spot, share, letters) : [];
    });
  }

  get placed(): Choice["placed"] {
    return this.#choice.placed;
  }

  /** Where a label of full size has free ground at a node in this view, all of it, whatever other names there are */
  freeFor(key: string, label: string): readonly Spot[] {
    if (!this.#movement.arrived) return [];
    const { letters } = this;
    return this.#choice.freeFor(key, label, this.#zoom / letters, letters);
  }

  /** Of their size, what letters are drawn at */
  get letters(): number {
    return this.#lettersOf(this.#choice);
  }

  shows(spot: Standing, zoom: number): boolean {
    const { ratio } = this.#parts.sigma.getCamera();
    return !this.#isHidden && this.#shownAt(zoom, ratio, this.letters)(spot);
  }

  // While the view gets a little smaller the names stay as they were, though they may touch by then: without this half of
  // them would be gone at the first pixel, until those for the new size are chosen
  #shownAt(zoom: number, ratio: number, letters: number) {
    const smaller = this.#choice.whole / (zoom * ratio);
    const by = Math.min(OTHER, Math.max(1, smaller));
    return ({ from }: Standing) => from <= ((by * zoom) / letters) * NEARLY;
  }

  // As the camera has this ratio at the zoom
  #refresh(zoom: number, ratio: number, isAll = false): boolean {
    const whole = zoom * ratio;
    if (this.#isEarly(whole)) return true;
    this.#lookAtFrame();
    this.#zoom = zoom;
    this.#next = this.#nextFor(whole);
    return isAll || this.#isAtOnce() ? this.go(Infinity) : this.#start();
  }

  // The view has left the whole graph for some nodes, or shows it again
  #lookAtFrame(): void {
    const isFramed = this.#parts.middle() !== undefined;
    // Those that are to be chosen from the start anyway do not go by where they stood without it
    const isChosen = !this.#isStale || this.#next !== undefined;
    if (isFramed !== this.#isFramed && isChosen) this.changed();
    this.#isFramed = isFramed;
  }

  // Where no name is to be seen yet they are not to come later than the nodes
  #isAtOnce(): boolean {
    const isFirst = this.#choice.whole === 0 || this.#isHidden;
    return isFirst || this.#parts.sigma.getGraph().order <= AT_ONCE;
  }

  // A graph that has changed takes a frame to be drawn, and the choice begins after it
  #start(): boolean {
    return this.#next?.anew === 0 && this.go();
  }

  #lettersOf({ letters }: Choice): number {
    return lettersAt(letters, this.#parts.sigma.getCamera().ratio);
  }

  #sidesNow(): string {
    const { width, height } = this.#parts.sigma.getDimensions();
    return `${width} ${height}`;
  }

  *#chosen(whole: number, frame: Frame): Work<Choice> {
    const [text, naming, { sigma }] = [
      this.#textIn(),
      this.#naming,
      this.#parts,
    ];
    const isKept = this.#isKept && this.#size === this.#sidesNow();
    const stood = (isKept ? this.#choice : NOTHING).placed;
    const read = this.#read ?? readGraph(sigma.getGraph(), naming, stood);
    const before = { ...this.#choice, read };
    return yield* choose(this.#parts, text, naming, whole, frame, before);
  }

  // It is 0 where a side is as long as the margins around the graph: no name has room, and to find that out takes long
  #isEarly(whole: number): boolean {
    return whole <= 0 || !this.#movement.arrived || this.#isUnseen;
  }

  // What is on its way goes on, unless it is for another view of the whole graph
  #nextFor(whole: number): Next {
    const next = this.#next;
    if (this.#isFor(whole))
      return next ?? { work: this.#closer(this.#choice), anew: 0 };
    if (next && !isOther(whole, next.anew)) return next;
    this.#asked = this.#sidesNow();
    return { work: this.#anew(whole), anew: whole };
  }

  #isFor(whole: number): boolean {
    return !this.#isStale && !isOther(whole, this.#choice.whole);
  }

  // Where nothing that names are chosen by has changed these are the same as before, as when the whole graph is shown again
  *#anew(whole: number): Work {
    // It may be another one when all is done
    const size = this.#asked;
    const choice = yield* this.#chosen(whole, frameIn(this.#parts));
    yield* this.#closer(choice);
    this.#choice = choice;
    [this.#isKept, this.#size] = [false, size];
    this.#read = undefined;
    this.#isStale = this.#isHidden = false;
  }

  // The view may come closer meanwhile
  *#closer(choice: Choice): Work {
    const wanted = () => this.#zoom / this.#lettersOf(choice);
    for (let at = 0; at < wanted();) {
      at = wanted();
      yield* choice.find(at);
    }
  }
}
