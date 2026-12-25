// The force layout as it is seen: its forces say how near the nodes stand to each other; how they are turned, how large
// they are and where names have room comes after.
import type { GraphData } from "../data.ts";
import { written } from "../label-text.js";
import { ForceRun } from "./force.js";
import {
  frameOf,
  framed,
  isFew,
  longIn,
  PLAIN,
  unframed,
  type Frame,
} from "./frame.js";
import { dice, edgesOf } from "./links.js";
import type { Place, Places } from "./place.ts";
import { Polish } from "./polish.js";
import { RADIUS, UNSEEN, type Seen } from "./seen.js";

// Nodes are tried in so many rounds, nearer in each. Those that stood already are in the last ones only
const ROUNDS = 12;
const NEAR = 8;
// Each place that is tried for a node is held against all edges, once for each edge of the node: twice as many edges are
// four times the work. With this many it takes about a second, and among more there is no room to be found for names
const MOST_EDGES = 300;

/** A graph that stood, with new nodes near their neighbours */
export interface Stood {
  readonly places: Places;
  readonly frame: Frame;
  readonly isNew: (id: string) => boolean;
}

interface Try {
  readonly node: number;
  readonly round: number;
}

const mapped = (places: Places, to: (place: Place) => Place): Places =>
  new Map([...places].map(([id, place]) => [id, to(place)]));

const isTried = (data: GraphData): boolean =>
  isFew(data.nodes.length) && edgesOf(data).length <= MOST_EDGES;

const runOf = (data: GraphData, stood: Stood | undefined): ForceRun =>
  new ForceRun(
    data,
    stood && mapped(stood.places, (place) => unframed(place, stood.frame)),
  );

/**
 * The forces, then in a small graph a node at a time to where names have room. Such a graph that has grown needs no
 * forces: its new nodes find their places among those that stand
 */
export class SeenForce {
  readonly #data: GraphData;
  readonly #seen: Seen;
  readonly #run: ForceRun;
  readonly #stood: Stood | undefined;
  #frame: Frame;
  readonly #held = new Map<string, Place>();
  #at: Place[] | undefined;
  #polish: Polish | undefined;
  #tries: Try[] = [];

  constructor(data: GraphData, seen: Seen, stood?: Stood) {
    this.#data = data;
    this.#seen = seen;
    this.#stood = stood;
    this.#frame = stood?.frame ?? PLAIN;
    this.#run = runOf(data, stood);
    if (stood && isTried(data)) this.#begin(stood.places);
  }

  get done(): boolean {
    return this.#polish ? this.#tries.length === 0 : this.#run.done;
  }

  /** For the next run, once the graph has grown */
  get frame(): Frame {
    return this.#frame;
  }

  step(): void {
    if (this.#polish) return this.#improve(this.#polish);
    this.#run.step();
    if (this.#run.done) this.#end();
  }

  // What the user has dropped somewhere is to stay there: then nothing is turned
  #end(): void {
    const { length } = this.#data.nodes;
    if (length < 2) return;
    if (!this.#stood && this.#held.size === 0)
      this.#frame = frameOf(this.#data, this.#run.places(), this.#seen);
    if (isTried(this.#data)) this.#begin(this.places());
  }

  #wide(label: string): number {
    return label === "" ? 0 : this.#seen.width(label);
  }

  #begin(places: Places): void {
    const { nodes } = this.#data;
    this.#at = nodes.map(({ id }) => places.get(id)!);
    this.#polish = new Polish(
      {
        at: this.#at,
        radius: RADIUS,
        names: nodes.map(({ label }) => this.#wide(written(label))),
        edges: edgesOf(this.#data),
        long: longIn(nodes.length, this.#seen),
      },
      dice(1),
    );
    const isFirst = (id: string) => this.#stood?.isNew(id) ?? true;
    this.#tries = Array.from({ length: ROUNDS }, (_, round) =>
      nodes.flatMap(({ id }, node) =>
        round >= NEAR || isFirst(id) ? { node, round } : [],
      ),
    )
      .flat()
      .reverse();
  }

  #improve(polish: Polish): void {
    const { node, round } = this.#tries.pop() ?? { node: -1, round: 0 };
    const id = this.#data.nodes[node]?.id;
    if (id !== undefined && !this.#held.has(id)) polish.improve(node, round);
  }

  hold(id: string, place: Place): void {
    this.#held.set(id, place);
    this.#run.hold(id, unframed(place, this.#frame));
    const node = this.#data.nodes.findIndex((each) => each.id === id);
    if (node >= 0) this.#polish?.put(node, place);
  }

  /** Where the nodes stand now */
  places(): Places {
    const at = this.#at;
    const all = at
      ? this.#data.nodes.map(({ id }, i) => [id, at[i]] as const)
      : mapped(this.#run.places(), (place) => framed(place, this.#frame));
    return new Map(
      [...all].map(([id, place]) => [id, this.#held.get(id) ?? place]),
    );
  }
}

/** The whole run at once */
export function force(data: GraphData, seen: Seen = UNSEEN): Places {
  const run = new SeenForce(data, seen);
  while (!run.done) run.step();
  return run.places();
}
