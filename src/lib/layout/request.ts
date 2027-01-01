// What the application's own layout function is asked, and what it answers.
import type { Room } from "../box/drawn.ts";
import { givenOf, type GraphData } from "../data.js";
import { own } from "../own.js";
import type {
  DataIssue,
  GraphEdge,
  GraphNode,
  LayoutFunction,
  LayoutOptions,
} from "../types.ts";
import type { Place, Places } from "./place.ts";
import { UNSEEN } from "./seen.js";
import { sameShape } from "./wanted.js";

export type Answer =
  { readonly places: ReadonlyMap<string, Place> } | { readonly error: unknown };

export interface Request {
  readonly data: GraphData;
  /** The data before the graph grew or shrank; undefined when it is laid out anew */
  readonly before: GraphData | undefined;
  readonly options: LayoutOptions;
}

// Further out the numbers get too coarse for the distances in a graph
const FURTHEST = 1e9;
const isUsable = (value: unknown): value is number =>
  typeof value === "number" && Math.abs(value) <= FURTHEST;

// Each number is read once: it is the application's object, which may answer anything
function placeOf(place: unknown): Place | undefined {
  const { x, y } = Object(place) as Partial<Record<"x" | "y", unknown>>;
  return isUsable(x) && isUsable(y) ? { x, y } : undefined;
}

// Until there is a drawing to measure by
const NO_ROOM: Room = {
  sizeOf: () => ({ width: 0, height: 0 }),
  view: UNSEEN.view,
  key: "",
  placed: () => undefined,
};

// Also one of another frame or library, which is no instance of this page's Map
const isMap = (answer: unknown): answer is ReadonlyMap<string, unknown> =>
  typeof (Object(answer) as Partial<Places>).get === "function";

// A copy, since the application may change its own later, and of the nodes in the graph only
function checked(answer: unknown, nodes: readonly GraphNode[]): Answer {
  if (!isMap(answer))
    return { error: new TypeError("The layout did not answer with a Map.") };
  const places = new Map<string, Place>();
  for (const { id } of nodes) {
    const place = placeOf(answer.get(givenOf(id)));
    if (place) places.set(id, place);
  }
  return { places };
}

const isPromise = (answer: unknown): answer is PromiseLike<unknown> =>
  typeof (Object(answer) as Partial<PromiseLike<unknown>>).then === "function";

function ask(
  layout: LayoutFunction,
  { data: { nodes, edges }, options }: Request,
  room: Room,
  later: (answer: Answer) => void,
): Answer | undefined {
  try {
    // Arrays of its own, with its own objects: an application may sort them, and the styles go by the order
    const theirs = {
      nodes: nodes.map((node) => own<GraphNode>(node)),
      edges: edges.map((edge) => own<GraphEdge>(edge)),
    };
    const { sizeOf, view } = room;
    const answer: unknown = layout(theirs, own<LayoutOptions>(options), {
      sizeOf,
      view,
    });
    if (!isPromise(answer)) return checked(answer, nodes);
    void Promise.resolve(answer)
      .then((places) => checked(places, nodes))
      .catch((error: unknown) => ({ error }))
      .then(later);
    return undefined;
  } catch (error) {
    return { error };
  }
}

/** The latest request, whose answer alone counts */
export class Requests {
  readonly #answered: () => void;
  readonly #numbers = new WeakMap<LayoutFunction, number>();
  #count = 0;
  #latest: Request | undefined;
  #answer: Answer | undefined;
  #taken = true;
  /** What the function is told of sizes and room, as they are by now */
  room = NO_ROOM;
  // And as it was told last
  #told = NO_ROOM;

  /** `answered` hears that an answer has come that was awaited */
  constructor(answered: () => void) {
    this.#answered = answered;
  }

  get latest(): Request | undefined {
    return this.#latest;
  }

  /** Whether the graph has boxes, under whichever layout: they are what the room's key is made of */
  get hasBoxes(): boolean {
    return this.room.key !== "";
  }

  /** Whether it was told of a box */
  get isBoxed(): boolean {
    return this.#latest !== undefined && this.#told.key !== "";
  }

  /** Whether it was told of another width of the element */
  isOtherWidth(width: number): boolean {
    const [told] = this.#told.key.split(" ", 1);
    return this.isBoxed && width > 0 && Number(told) !== width;
  }

  /** Its answer is not there, or not taken */
  get awaited(): "anew" | "change" | undefined {
    if (this.#taken) return undefined;
    return this.#latest?.before ? "change" : "anew";
  }

  /** Tells a function with its options, by their values, from any other */
  keyOf(
    layout: LayoutFunction,
    { hierarchyTypes, direction, center }: LayoutOptions,
  ): string {
    const number = this.#numbers.get(layout) ?? (this.#count += 1);
    this.#numbers.set(layout, number);
    return JSON.stringify([number, hierarchyTypes, direction, center]);
  }

  ask(layout: LayoutFunction, request: Request): void {
    this.#latest = request;
    this.#taken = false;
    this.#told = this.room;
    this.#answer = ask(layout, request, this.room, (answer) => {
      if (this.#latest !== request) return;
      this.#answer = answer;
      this.#answered();
    });
  }

  /**
   * Whether these data, or the graph they are of, were asked about last, with these sizes: `now` is what stands for it
   */
  isFor(data: GraphData, now: GraphData): boolean {
    if (this.room.key !== this.#told.key) return false;
    return now === data || sameShape(this.#latest!.data, data, true);
  }

  /** The answer that is there to be taken is a failure */
  get isFailed(): boolean {
    return this.#answer !== undefined && "error" in this.#answer;
  }

  // Where the layout has put them, by the sizes that it was told
  #heed(answer: Answer | undefined): void {
    if (answer && "places" in answer) this.#told.placed(answer.places);
  }

  /** The answer, once; undefined while there is none, and while a failure is held back */
  take(isFailureHeld: boolean): Answer | undefined {
    if (isFailureHeld && this.isFailed) return undefined;
    const answer = this.#answer;
    this.#answer = undefined;
    this.#taken ||= answer !== undefined;
    this.#heed(answer);
    return answer;
  }

  /** An answer that comes yet is ignored */
  forget(): void {
    this.#latest = undefined;
    this.#answer = undefined;
    this.#taken = true;
  }
}

/** What of the last answer could not be used */
export class Unusable {
  #unplaced: ReadonlySet<string> = new Set();
  #failed: readonly DataIssue[] = [];
  /** What of the look was found unusable as the boxes were measured */
  ofLook: readonly DataIssue[] = [];

  clear(): void {
    this.#unplaced = new Set();
    this.#failed = [];
  }

  /** `nodes` are those that are to have a place in it */
  found(answer: Answer, nodes: readonly GraphNode[]): void {
    this.clear();
    if ("error" in answer)
      this.#failed = [{ kind: "failed-layout", error: answer.error }];
    else
      this.#unplaced = new Set(
        nodes.map(({ id }) => id).filter((id) => !answer.places.has(id)),
      );
  }

  /** With the nodes as they are by now */
  issues(nodes: readonly GraphNode[]): readonly DataIssue[] {
    const unplaced = nodes.filter(({ id }) => this.#unplaced.has(id));
    return [
      ...this.#failed,
      ...this.ofLook,
      ...unplaced.map((node) => ({ kind: "unplaced-node", node }) as const),
    ];
  }
}
