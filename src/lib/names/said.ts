// What the names say that are cut: no other says the same, in full or cut as well, or it would be read as that.
import { wholesOf, type Candidate, type Named } from "./candidates.js";
import { isCut, saidBy, type Text } from "./spots.js";

interface Waiting {
  readonly name: Named;
  readonly candidates: readonly Candidate[];
}

// The sign that a name is cut stands where so many letters would: without them it is still read as the whole
const LETTERS = 2;

export class Said {
  // Each with the name that says it, or none where several do
  readonly #texts = new Map<string, string | undefined>();
  readonly #text: Text;

  constructor(names: readonly Named[], text: Text) {
    this.#text = text;
    for (const { label } of names) {
      const said = saidBy([label]);
      for (let less = 0; less <= LETTERS; less += 1)
        this.#add(said.slice(0, said.length - less), label);
    }
  }

  #add(said: string, label: string): void {
    const isOther = this.#texts.has(said) && this.#texts.get(said) !== label;
    this.#texts.set(said, isOther ? undefined : label);
  }

  /** Whether a name that is cut there would say what another one does */
  has({ label }: Named, { spot }: Candidate): boolean {
    if (!isCut(label, spot.lines)) return false;
    const said = saidBy(spot.lines);
    return this.#texts.has(said) && this.#texts.get(said) !== label;
  }

  /** It stands there now, or no more */
  say({ label }: Named, { spot }: Candidate, is = true): void {
    if (!isCut(label, spot.lines)) return;
    if (is) this.#add(saidBy(spot.lines), label);
    else this.#texts.delete(saidBy(spot.lines));
  }

  /** Where a name would say what another one does it has its place in full, and waits there until it has the room */
  toldApart<One extends Waiting>(all: readonly One[]): One[] {
    const inFull = ({ name }: One, one: Candidate) =>
      this.has(name, one) ? wholesOf(name, one, this.#text) : [one];
    return all.map((it) =>
      it.candidates.some((one) => this.has(it.name, one))
        ? { ...it, candidates: it.candidates.flatMap((one) => inFull(it, one)) }
        : it,
    );
  }
}
