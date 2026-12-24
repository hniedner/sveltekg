// Which node is pointed at: the one under the mouse or a pen, or the one with the keyboard's ring, whichever came last,
// and the other one once that ends. The node under the pointer that is told is also the one that looks hovered.
import type { Drawn } from "./drawing.ts";
import type { GraphNode } from "./types.ts";

// The picture is at rest once nothing in it has moved for so long, in milliseconds: until then the drawing library may
// still look at one before
const CALM = 100;

/** What of the drawing library it needs */
type Seen = Pick<
  Drawn,
  | "on"
  | "getGraph"
  | "getCamera"
  | "getMouseCaptor"
  | "getTouchCaptor"
  | "setNodeState"
>;
type Listener = (node: GraphNode | undefined) => void;

class Pointing {
  readonly #sigma: Seen;
  readonly #tell: (key: string | undefined) => void;
  readonly #looked: (keys: string[]) => void;
  // What the library has found under the pointer or a finger, by its key
  #under: string | undefined;
  // The same as it was found at rest: what passes under the pointer while the picture moves is not pointed at
  #at: string | undefined;
  #ring: string | undefined;
  // From outside
  #given: string | undefined;
  #isRingLast = false;
  // Where the mouse or the pen is; unknown to a finger
  #pointer: "inside" | "outside" | undefined;
  #isLost = false;
  #isEnded = false;
  // The nodes are on their way
  #isRunning = false;
  #resting: ReturnType<typeof setTimeout> | undefined;
  #isDue = false;
  #told: string | undefined;
  #looks: string[] = [];

  constructor(
    sigma: Seen,
    tell: (key: string | undefined) => void,
    looked: (keys: string[]) => void,
  ) {
    this.#sigma = sigma;
    this.#tell = tell;
    this.#looked = looked;
  }

  enter(key: string): void {
    this.#under = key;
    if (this.#resting !== undefined) return;
    this.#at = key;
    this.#isRingLast = false;
    this.#later();
  }

  leave(): void {
    this.#under = this.#at = undefined;
    this.#later();
  }

  pointer(is: "inside" | "outside" | undefined): void {
    if (is === this.#pointer) return;
    this.#pointer = is;
    this.#later();
  }

  // Sigma (4.1.2) has a dragged node hovered to the end of the drag, and looks for what is under the pointer no more once
  // that has left the drawing: let go out there, the node would stay hovered
  drop(key: string): void {
    if (this.#pointer !== "outside") return;
    this.#sigma.setNodeState(key, { isHovered: false });
    this.leave();
  }

  lost(is: boolean): void {
    this.#isLost = is;
    this.moved();
    this.#later();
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
    clearTimeout(this.#resting);
    this.#resting = setTimeout(() => this.#rest(), CALM);
  }

  end(): void {
    clearTimeout(this.#resting);
    this.#isEnded = this.#isLost = true;
    this.#say();
  }

  // A picture may take longer than that
  #rest(): void {
    if (this.#isRunning || this.#sigma.getCamera().isAnimating())
      return this.moved();
    this.#resting = undefined;
    this.#at = this.#under;
    this.#later();
  }

  // Together with what else the task brings: the library tells of the node that is left before the one that is entered
  #later(): void {
    if (this.#isDue) return;
    this.#isDue = true;
    queueMicrotask(() => {
      this.#isDue = false;
      if (this.#isEnded) return;
      this.#look();
      this.#say();
    });
  }

  #isDrawn(key: string | undefined): key is string {
    return key !== undefined && this.#sigma.getGraph().hasNode(key);
  }

  #now(): string | undefined {
    if (this.#isLost) return undefined;
    const under = this.#pointer === "inside" ? this.#at : undefined;
    const both = [under, this.#ring];
    return (this.#isRingLast ? both.reverse() : both).find((key) =>
      this.#isDrawn(key),
    );
  }

  // The ring is a look of its own. A node that a finger has touched, or that is dragged outside, looks so untold
  #look(): void {
    const now = this.#now() ?? this.#at;
    const own = now === this.#at ? now : undefined;
    const looks = [own, this.#given].filter((key) => this.#isDrawn(key));
    const past = this.#looks.filter(
      (key) => !looks.includes(key) && this.#isDrawn(key),
    );
    past.forEach((key) => this.#sigma.setNodeState(key, { pointed: false }));
    looks.forEach((key) => this.#sigma.setNodeState(key, { pointed: true }));
    this.#looks = looks;
    this.#looked(looks);
  }

  #say(): void {
    const now = this.#now();
    if (now === this.#told) return;
    this.#told = now;
    this.#tell(now);
  }
}

/** `looked` hears which nodes look hovered */
export function pointing(
  sigma: Seen,
  nodeAt: (key: string) => GraphNode | undefined,
  looked: (keys: string[]) => void,
) {
  const listeners = new Set<Listener>();
  const it = new Pointing(
    sigma,
    (key) => {
      const node = key === undefined ? undefined : nodeAt(key);
      listeners.forEach((listener) => listener(node));
    },
    looked,
  );
  sigma.on("enterNode", ({ node }) => it.enter(node));
  sigma.on("leaveNode", () => it.leave());
  sigma.on("leaveStage", () => it.pointer("outside"));
  sigma.on("nodeDragEnd", ({ node }) => it.drop(node));
  sigma.on("webglContextLost", () => it.lost(true));
  sigma.on("webglContextRestored", () => it.lost(false));
  sigma.on("kill", () => it.end());
  sigma.getMouseCaptor().on("mousemove", () => it.pointer("inside"));
  sigma.getTouchCaptor().on("touchdown", () => it.pointer(undefined));
  sigma.getCamera().on("updated", () => it.moved());
  return {
    /** Hears which node is pointed at, or that none is, once for each change, until what it returns is called */
    onPoint(this: void, listener: Listener): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    ring: (key?: string) => it.ring(key),
    point: (key?: string) => it.point(key),
    shown: (isArrived: boolean) => it.shown(!isArrived),
    moved: (isArrived: boolean) => it.moved(!isArrived),
  };
}
