// Which node is pointed at: the one under the mouse or a pen, or the one with the keyboard's ring, whichever came last,
// and the other one once that ends. The node under the pointer that is told is also the one that looks hovered.
import type { Drawn } from "./drawing.ts";
import type { Place } from "./layout/place.ts";
import type { GraphNode } from "./types.ts";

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
type Listener = (node: GraphNode | undefined) => void;

export class Pointing {
  readonly #sigma: Seen;
  readonly #nodeAt: (key: string) => GraphNode | undefined;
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
  #listener: Listener | undefined;
  #told: string | undefined;
  #looks: string[] = [];

  constructor(
    sigma: Seen,
    nodeAt: (key: string) => GraphNode | undefined,
    looked: (keys: string[]) => void,
  ) {
    this.#sigma = sigma;
    this.#nodeAt = nodeAt;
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
  hear(listener: Listener): () => void {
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
    if (this.#isDrawn(this.#under))
      this.#sigma.setNodeState(this.#under, { isHovered: false });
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
    if (this.#isRunning || this.#sigma.getCamera().isAnimating())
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
    return key !== undefined && this.#sigma.getGraph().hasNode(key);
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
    past.forEach((key) => this.#sigma.setNodeState(key, { pointed: false }));
    looks.forEach((key) => this.#sigma.setNodeState(key, { pointed: true }));
    this.#looks = looks;
    this.#looked(looks);
  }

  #say(now: string | undefined): void {
    if (!this.#listener || now === this.#told) return;
    this.#told = now;
    this.#listener(now === undefined ? undefined : this.#nodeAt(now));
  }
}

/** `looked` hears which nodes look hovered */
export function pointing(
  ...parts: ConstructorParameters<typeof Pointing>
): Pointing {
  const [sigma] = parts;
  const it = new Pointing(...parts);
  sigma.on("enterNode", ({ node, event }) => it.enter(node, event));
  sigma.on("leaveNode", () => it.leave());
  sigma.on("afterRender", () => it.drawn());
  sigma.on("leaveStage", () => it.pointer("outside"));
  sigma.on("nodeDragEnd", () => it.drop());
  sigma.on("kill", () => it.end());
  sigma.getMouseCaptor().on("mousemove", (event) => it.move(event));
  sigma.getTouchCaptor().on("touchdown", () => it.touch());
  sigma.getContainer().addEventListener("pointercancel", () => it.cancel());
  sigma.getCamera().on("updated", () => it.moved());
  return it;
}
