// Where the names of nodes that are singled out stand: found once, or they would change their side while the view moves.
import type { Kept } from "./graph.ts";
import type { Spot } from "./spots.ts";

export type Stand = Pick<Spot, "side" | "lines">;

/** What places are found for: they are looked for anew for other names, and in another way of labels */
type For = readonly [placed: ReadonlyMap<string, Kept>, way: string];

export class Stands {
  #for: readonly unknown[] = [];
  // By the key of the node
  readonly #found = new Map<string, Stand>();

  /** To be called before each drawing, with the keys of all that are singled out */
  begin(now: For, keys: ReadonlySet<string>): void {
    const isSame = now.every((one, i) => one === this.#for[i]);
    this.#for = now;
    for (const key of [...this.#found.keys()])
      if (!isSame || !keys.has(key)) this.#found.delete(key);
  }

  of(key: string, find: () => Stand): Stand {
    const stand = this.#found.get(key) ?? find();
    this.#found.set(key, stand);
    return stand;
  }
}
