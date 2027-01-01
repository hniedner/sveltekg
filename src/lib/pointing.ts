// Which node is pointed at: the one under the mouse or a pen, or the one with the keyboard's ring, whichever came last,
// and the other one once that ends. The node under the pointer that is told is also the one that looks hovered. The same
// of which line is under the pointer, which has no ring.
import type { Drawn } from "./drawing.ts";
import type { Place } from "./layout/place.ts";
import { isOtherEdge, isSameEdge } from "./pressed.js";
import type { GraphEdge, GraphNode } from "./types.ts";

// The picture is at rest once nothing in it has moved for so long, in milliseconds: until then the drawing library may
// still look at one before
const CALM = 100;
// The library finds what is under the pointer some pictures after it has moved
const SOON = 4;

/** What of the drawing library it needs */
type Seen = Pick<
  Drawn,
  | "on"
  | "getGraph"
  | "getContainer"
  | "getCamera"
  | "getMouseCaptor"
  | "getTouchCaptor"
  | "setNodeState"
>;
type SeenOfLines = Omit<Seen, "setNodeState"> & Pick<Drawn, "setEdgeState">;
type Listener<Thing> = (thing: Thing | undefined) => void;

/** Nodes or lines, by names that are theirs for as long as they are drawn */
interface Things<Thing> {
  readonly isDrawn: (name: string) => boolean;
  readonly at: (name: string) => Thing | undefined;
  /** The library is to have it under the pointer no more, and to look anew */
  readonly unhover: (name: string) => void;
  /** Looks as the one that is pointed at, or no longer so */
  readonly look: (name: string, pointed: boolean) => void;
  /** Whether what has a name now is to be told, though that name was told before */
  readonly isOther?: (
    before: Thing | undefined,
    now: Thing | undefined,
  ) => boolean;
}

export class Pointing<Thing = GraphNode> {
  readonly #camera: Pick<Drawn, "getCamera">;
  readonly #things: Things<Thing>;
  readonly #looked: (keys: string[]) => void;
  // What the library has found under the pointer or a finger, by its key
  #under: string | undefined;
  // The same if the pointer has come to it, or the picture is at rest: what passes under a pointer that rests is not
  // pointed at
  #at: string | undefined;
  #ring: string | undefined;
  // From outside
  #given: string | undefined;
  #isRingLast = false;
  // Where the mouse or the pen is; unknown to a finger
  #pointer: "inside" | "outside" | undefined;
  // Where that is, in pixels, and where it rested before it moved
  #spot: Place | undefined;
  #rested: Place | undefined;
  // Pictures since it has moved, or none since the picture began to move
  #pictures = Infinity;
  #isEnded = false;
  // The nodes are on their way
  #isRunning = false;
  #resting: ReturnType<typeof setTimeout> | undefined;
  #isDue = false;
  #listener: Listener<Thing> | undefined;
  #told: string | undefined;
  #toldOf: Thing | undefined;
  #looks: string[] = [];

  constructor(
    camera: Pick<Drawn, "getCamera">,
    things: Things<Thing>,
    looked: (keys: string[]) => void,
  ) {
    this.#camera = camera;
    this.#things = things;
    this.#looked = looked;
  }

  /** The library has found a node where the pointer was when it began to look */
  enter(key: string, spot: Place): void {
    this.#under = key;
    if (this.#pointer === "outside") return;
    if (this.#resting !== undefined && !this.#isSoughtAt(spot)) return;
    this.#at = key;
    this.#isRingLast = false;
    this.#later();
  }

  leave(): void {
    this.#under = this.#at = undefined;
    this.#later();
  }

  /** The mouse or the pen moves in the drawing */
  move({ x, y }: Place): void {
    if (this.#pictures > SOON) this.#rested = this.#spot;
    this.#spot = { x, y };
    if (this.#pointer !== "inside" || this.#at !== this.#under) this.#forget();
    this.#pictures = 0;
    this.pointer("inside");
  }

  touch(): void {
    this.#forget();
    this.#pictures = 0;
    this.pointer(undefined);
  }

  pointer(is: "inside" | "outside" | undefined): void {
    if (is === this.#pointer) return;
    this.#pointer = is;
    this.#later();
  }

  /** The browser has taken it for itself, as to scroll the page */
  cancel(): void {
    this.#at = undefined;
    this.#pointer = "outside";
    this.#later();
  }

  drawn(): void {
    this.#pictures += 1;
  }

  // Sigma (4.1.2) has a dragged node hovered to the end of the drag, and looks for what is under the pointer no more once
  // that has left the drawing: let go out there, the node would stay hovered
  drop(): void {
    if (this.#pointer === "outside") this.#forget();
  }

  /**
   * Hears which node is pointed at, or that none is, once for each change, until what it returns is called: then none is,
   * for it. What is there already it hears once the picture is at rest
   */
  hear(listener: Listener<Thing>): () => void {
    this.#listener = listener;
    this.moved();
    return () => {
      this.#say(undefined);
      this.#listener = undefined;
    };
  }

  /** The keyboard's ring is on this node */
  ring(key: string | undefined): void {
    if (key === this.#ring) return;
    this.#ring = key;
    if (key !== undefined) this.#isRingLast = true;
    this.#later();
  }

  /** This one is to look hovered too, which is told to nobody */
  point(key: string | undefined): void {
    this.#given = key;
    this.#later();
  }

  /** Another graph is drawn. Of a node that is gone the library does not tell that the pointer has left it */
  shown(isRunning: boolean): void {
    if (!this.#isDrawn(this.#under)) this.#under = this.#at = undefined;
    this.moved(isRunning);
    this.#later();
  }

  /** The nodes stand elsewhere, and are on their way or not; or the view does */
  moved(isRunning = this.#isRunning): void {
    this.#isRunning = isRunning;
    if (this.#resting === undefined) this.#pictures = Infinity;
    clearTimeout(this.#resting);
    this.#resting = setTimeout(() => this.#rest(), CALM);
  }

  end(): void {
    clearTimeout(this.#resting);
    this.#isEnded = true;
  }

  // What was hovered by a finger, by a pointer that has left or by passing under one: the library is to look anew where
  // it is now, and tells then of the same node too
  #forget(): void {
    if (this.#isDrawn(this.#under)) this.#things.unhover(this.#under);
    this.leave();
  }

  // While the picture moves: whether the pointer has come there by itself. A look that comes late may be of where it
  // rested before, and is then to be done anew
  #isSoughtAt({ x, y }: Place): boolean {
    if (this.#pictures > SOON) return false;
    const isLate = x === this.#rested?.x && y === this.#rested.y;
    if (isLate) this.#forget();
    return !isLate;
  }

  // A picture may take longer than that
  #rest(): void {
    if (this.#isRunning || this.#camera.getCamera().isAnimating())
      return this.moved();
    this.#resting = undefined;
    if (this.#pointer !== "outside") this.#at = this.#under;
    this.#later();
  }

  // Together with what else the task brings: the library tells of the node that is left before the one that is entered
  #later(): void {
    if (this.#isDue) return;
    this.#isDue = true;
    queueMicrotask(() => {
      this.#isDue = false;
      if (this.#isEnded) return;
      const now = this.#now();
      this.#look(now);
      this.#say(now);
    });
  }

  #isDrawn(key: string | undefined): key is string {
    return key !== undefined && this.#things.isDrawn(key);
  }

  #now(): string | undefined {
    const under = this.#pointer === "inside" ? this.#at : undefined;
    const both = [under, this.#ring];
    return (this.#isRingLast ? both.reverse() : both).find((key) =>
      this.#isDrawn(key),
    );
  }

  // The ring is a look of its own. A node that a finger has touched, or that is dragged outside, looks so untold
  #look(now = this.#at): void {
    const own = now === this.#at ? now : undefined;
    const looks = [own, this.#given].filter((key) => this.#isDrawn(key));
    const past = this.#looks.filter(
      (key) => !looks.includes(key) && this.#isDrawn(key),
    );
    past.forEach((key) => this.#things.look(key, false));
    looks.forEach((key) => this.#things.look(key, true));
    this.#looks = looks;
    this.#looked(looks);
  }

  #say(now: string | undefined): void {
    if (!this.#listener) return;
    const thing = now === undefined ? undefined : this.#things.at(now);
    const isOther = () => this.#things.isOther?.(this.#toldOf, thing);
    if (now === this.#told && !isOther()) return;
    [this.#told, this.#toldOf] = [now, thing];
    this.#listener(thing);
  }
}

// The pointer, as the library tells of it beside what it finds under it
function listenToPointer<Thing>(
  it: Pointing<Thing>,
  sigma: Omit<Seen, "setNodeState">,
): void {
  sigma.on("afterRender", () => it.drawn());
  sigma.on("leaveStage", () => it.pointer("outside"));
  sigma.on("kill", () => it.end());
  sigma.getMouseCaptor().on("mousemove", (event) => it.move(event));
  sigma.getTouchCaptor().on("touchdown", () => it.touch());
  sigma.getContainer().addEventListener("pointercancel", () => it.cancel());
  sigma.getCamera().on("updated", () => it.moved());
}

const nodesIn = (
  sigma: Seen,
  nodeAt: (key: string) => GraphNode | undefined,
): Things<GraphNode> => ({
  isDrawn: (key) => sigma.getGraph().hasNode(key),
  at: nodeAt,
  unhover: (key) => sigma.setNodeState(key, { isHovered: false }),
  look: (key, pointed) => sigma.setNodeState(key, { pointed }),
});

/** `looked` hears which nodes look hovered */
export function pointing(
  sigma: Seen,
  nodeAt: (key: string) => GraphNode | undefined,
  looked: (keys: string[]) => void,
): Pointing {
  const it = new Pointing(sigma, nodesIn(sigma, nodeAt), looked);
  sigma.on("enterNode", ({ node, event }) => it.enter(node, event));
  sigma.on("leaveNode", () => it.leave());
  sigma.on("nodeDragEnd", () => it.drop());
  listenToPointer(it, sigma);
  return it;
}

/**
 * The lines, by a number for each that the pointer comes to: a key of the drawing is a place in the data, where another line
 * may stand by now. `key` is the one the library has a line by
 */
class Lines implements Things<GraphEdge> {
  readonly #sigma: SeenOfLines;
  // The line that was found under the pointer last, and where
  #found:
    | { readonly name: string; readonly key: string; readonly edge: GraphEdge }
    | undefined;
  #count = 0;
  // The library has it there still
  #isUnder = false;

  constructor(sigma: SeenOfLines) {
    this.#sigma = sigma;
  }

  #keyFor(name: string): string | undefined {
    if (this.#found?.name !== name) return undefined;
    const { key, edge } = this.#found;
    const graph = this.#sigma.getGraph();
    const isAt = (at: string) =>
      isSameEdge(graph.getEdgeAttribute(at, "edge"), edge);
    return graph.hasEdge(key) && isAt(key) ? key : graph.findEdge(isAt);
  }

  enter(key: string): string {
    const edge = this.#sigma.getGraph().getEdgeAttribute(key, "edge");
    const last = this.#found;
    const isLast = last !== undefined && isSameEdge(last.edge, edge);
    const name = isLast ? last.name : String((this.#count += 1));
    this.#found = { name, key, edge };
    this.#isUnder = true;
    return name;
  }

  leave(): void {
    this.#isUnder = false;
  }

  isDrawn = (name: string): boolean => this.#keyFor(name) !== undefined;

  at = (name: string): GraphEdge | undefined => {
    const key = this.#keyFor(name);
    return key === undefined
      ? undefined
      : this.#sigma.getGraph().getEdgeAttribute(key, "edge");
  };

  unhover = (name: string): void => {
    this.leave();
    this.#sigma.setEdgeState(this.#keyFor(name)!, { isHovered: false });
  };

  // A line stands for the first of several edges that are alike, which may be hidden by now
  isOther = isOtherEdge;

  // It looks hovered by the library's own state
  look = (): void => undefined;

  // Of one that the pointer has left nothing changes
  #hover(key: string | undefined, isHovered: boolean): void {
    if (!this.#isUnder || key === undefined) return;
    if (this.#sigma.getGraph().hasEdge(key))
      this.#sigma.setEdgeState(key, { isHovered });
  }

  /**
   * Another graph is drawn: where the library had a line under the pointer, there may be another one now. It has the line
   * where that is by now, or it would not tell that the pointer has left it
   */
  shown(): void {
    const found = this.#found;
    const key = found && this.#keyFor(found.name);
    if (!found || key === found.key) return;
    this.#found = key === undefined ? undefined : { ...found, key };
    this.#hover(found.key, false);
    this.#hover(key, true);
  }
}

/** Which line is pointed at: made once somebody listens, so that nothing is done for it on a page where nobody does */
export function linePointing(sigma: SeenOfLines, isRunning: boolean) {
  const lines = new Lines(sigma);
  const it = new Pointing(sigma, lines, () => undefined);
  sigma.on("enterEdge", ({ edge, event }) =>
    it.enter(lines.enter(edge), event),
  );
  sigma.on("leaveEdge", () => {
    lines.leave();
    it.leave();
  });
  listenToPointer(it, sigma);
  it.moved(isRunning);
  return {
    hear: (listener: Listener<GraphEdge>) => it.hear(listener),
    moved: (running: boolean) => it.moved(running),
    shown(running: boolean): void {
      lines.shown();
      it.shown(running);
    },
  };
}
