// What the names say that are cut: no other says the same, in full or cut as well, or it would be read as that.
import { knownAs } from "../data.js";
import { wholesOf, type Candidate, type Named } from "./candidates.js";
import { foldsOf, isCut, saidBy, type Text } from "./spots.js";

interface Waiting {
  readonly name: Named;
  readonly candidates: readonly Candidate[];
}

// The sign that a name is cut stands where so many letters would: without them it is still read as the whole
const LETTERS = 2;

// What a name is cut to there, or was before it stood there in full
type Stood = Pick<Candidate, "spot" | "cutTo">;
function cutTextOf(label: string, { spot, cutTo }: Stood) {
  const lines = cutTo ?? spot.lines;
  return isCut(label, lines) ? knownAs(saidBy(lines)) : undefined;
}

export class Said {
  // Each with the name that says it, or none where several do
  readonly #texts = new Map<string, string | undefined>();
  readonly #text: Text;

  constructor(names: readonly Named[], text: Text) {
    this.#text = text;
    for (const { label } of names) {
      const said = saidBy([label]);
      for (let less = 0; less <= LETTERS; less += 1)
        this.#add(knownAs(said.slice(0, said.length - less)), label);
    }
  }

  #add(said: string, label: string): void {
    const isOther = this.#texts.has(said) && this.#texts.get(said) !== label;
    this.#texts.set(said, isOther ? undefined : label);
  }

  /** Whether a name that is cut there would say what another one does */
  has({ label }: Named, { spot }: Candidate): boolean {
    if (!isCut(label, spot.lines)) return false;
    const said = knownAs(saidBy(spot.lines));
    return this.#texts.has(said) && this.#texts.get(said) !== label;
  }

  /**
   * It stands there now, or is to. Once it is there in full no other is cut to what it was cut to before. Answers whether
   * nothing said the same yet
   */
  say({ label }: Named, one: Stood): boolean {
    const said = cutTextOf(label, one);
    if (!said || this.#texts.has(said)) return false;
    this.#texts.set(said, label);
    return true;
  }

  /** It stands there no more */
  unsay({ label }: Named, one: Stood): void {
    const said = cutTextOf(label, one);
    if (said && this.#texts.get(said) === label) this.#texts.delete(said);
  }

  /** Where a name would say what another one does it has its place in full, and waits there until it has the room */
  toldApart<One extends Waiting>(it: One): One {
    const { name, candidates } = it;
    if (!candidates.some((one) => this.has(name, one))) return it;
    const folded = foldsOf(name.label, this.#text);
    const inFull = (one: Candidate) =>
      this.has(name, one) ? wholesOf(name, one, folded) : [one];
    return { ...it, candidates: candidates.flatMap(inFull) };
  }
}
