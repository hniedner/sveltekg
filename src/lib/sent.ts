// Where the view is sent, and how it goes along while the nodes move.
import { fitter, unitOf, type Reach } from "./fit-some.js";
import type { Keys } from "./graph.ts";
import type { Place, Places } from "./layout/place.ts";
import { WHOLE, type Measured } from "./measure.js";
import type { Mover } from "./mover.ts";
import { zoomOf } from "./room.js";
import type { Scaled, Seen } from "./view.ts";

// The camera close to a node, by its place or its key
function approach(
  sigma: Seen,
  { aim }: Pick<Mover, "aim">,
  { near }: Measured,
) {
  const to = (place: Place) => ({
    ...sigma.graphToFramedGraph(place),
    ratio: Math.min(aim().ratio, near()),
  });
  return {
    to,
    toNode: (key: string) => to(sigma.getGraph().getNodeAttributes(key)),
  };
}

// In frames, a quarter of a second: nobody has yet looked at a picture that moved for less
const SHORT = 15;

// Has the view go along with the nodes, which stand at these places by now
function follower(sigma: Seen, moves: Mover, measured: Scaled) {
  const { jump, glide, aim } = moves;
  const { to, toNode } = approach(sigma, { aim }, measured);
  let shown: Places = new Map();
  const sides = () => Object.values(sigma.getDimensions()).join(" ");
  let seenIn = "";
  // Since the graph was first shown whole
  let frames = 0;
  const draw = (places: Places, isWhole: boolean) => {
    measured.prepare(places, isWhole);
    sigma.refresh();
  };
  const whole = (places: Places) => {
    frames += 1;
    shown = places;
    seenIn = sides();
    draw(places, true);
    jump(WHOLE);
  };
  return {
    toNode,
    whole,
    sides,
    first(this: void, places: Places) {
      frames = 0;
      whole(places);
    },
    /**
     * The labels of nodes that have arrived need room beside the graph: from where it is whole without that it glides
     * there, if the nodes have moved for long enough to be looked at
     */
    glideWhole(this: void, places: Places) {
      const plain = measured.prepare(places, false);
      whole(places);
      const isSame = sigma.getCustomBBox()?.x[1] === plain.x[1];
      if (isSame || frames <= SHORT) return;
      const [x, y] = [plain.x, plain.y].map(([from, to]) => (from + to) / 2);
      const ratio = unitOf(sigma) / zoomOf(plain, sigma.getDimensions());
      jump({ ...sigma.graphToFramedGraph({ x, y }), ratio });
      glide(WHOLE);
    },
    /** Where the view has another size than then */
    wholeAgain(this: void) {
      if (seenIn !== sides()) whole(shown);
    },
    at: (id: string) => (places: Places) => {
      draw(places, false);
      jump(to(places.get(id)!));
    },
    /** `go` is called once the graph is drawn with the nodes at these places */
    with: (go: () => void) => (places: Places) => {
      draw(places, false);
      go();
    },
  };
}

type Goes = ReturnType<typeof follower>;

/** What the view was sent to: it stays with that until it is sent somewhere else or the user moves it */
interface Goal {
  /** The nodes have moved */
  readonly follow: (places: Places) => void;
  /** They are where they belong */
  readonly arrive: () => void;
  /** The view has another size */
  readonly again: () => void;
}

const nowhere = () => undefined;
const NOWHERE: Goal = { follow: nowhere, arrive: nowhere, again: nowhere };

// To one node. `isHeld`: the graph has been changed since it was shown whole
const toNode =
  (sigma: Seen, keys: Keys, goes: Goes) =>
  (id: string, move: Mover["jump"], isHeld: boolean): Goal => {
    const key = keys.of(id);
    const go = () => {
      // Hidden meanwhile, it is not in the graph
      if (sigma.getGraph().hasNode(key)) move(goes.toNode(key));
    };
    move(goes.toNode(key));
    return isHeld
      ? { ...NOWHERE, arrive: go }
      : { ...NOWHERE, follow: goes.at(id) };
  };

// To some nodes, or those of them that are drawn by then
function toSome(
  sigma: Seen,
  keys: Keys,
  goes: Goes,
  fitted: ReturnType<typeof fitter>,
  { jump }: Mover,
) {
  return (
    ids: readonly string[],
    move: Mover["jump"],
    isHeld: boolean,
  ): Goal => {
    let seenIn = goes.sides();
    const go = (by: Mover["jump"]) => {
      const there = ids
        .map((id) => keys.of(id))
        .filter((key) => sigma.getGraph().hasNode(key));
      if (there.length > 0) by(fitted(there));
    };
    go(move);
    return {
      follow: isHeld ? nowhere : goes.with(() => go(jump)),
      arrive: () => go(isHeld ? move : jump),
      again() {
        if (seenIn === goes.sides()) return;
        seenIn = goes.sides();
        go(jump);
      },
    };
  };
}

/** Sends the view somewhere and has it go along while the nodes move */
export function sender(
  sigma: Seen,
  keys: Keys,
  moves: Mover,
  measured: Scaled,
  reach: Reach,
) {
  const { jump, glide } = moves;
  const goes = follower(sigma, moves, measured);
  const { whole, wholeAgain } = goes;
  const goTo = toNode(sigma, keys, goes);
  const fitted = fitter(sigma, measured, reach);
  const fitTo = toSome(sigma, keys, goes, fitted, moves);
  let goal = NOWHERE;
  // The graph has been changed since it was shown whole: its box stays as it is, or all would move on the screen
  let held = false;
  const stop = () => {
    goal = NOWHERE;
  };
  // Not in each frame: another limit of the view has all drawn once more
  const end = () => {
    measured.measure();
    goal.arrive();
  };
  return {
    stop,
    fit(places: Places) {
      held = false;
      goal = { ...NOWHERE, follow: whole, again: wholeAgain };
      goes.first(places);
      measured.limit();
    },
    jumpTo: (id: string) => void (goal = goTo(id, jump, held)),
    glideTo: (id: string) => void (goal = goTo(id, glide, held)),
    fitTo: (ids: readonly string[], still: boolean) =>
      void (goal = fitTo(ids, still ? jump : glide, held)),
    follow(places: Places, arrived?: boolean, still?: boolean) {
      const isGlide = arrived && !still && goal.follow === whole;
      (isGlide ? goes.glideWhole : goal.follow)(places);
      if (arrived) end();
    },
    stay() {
      stop();
      held = true;
    },
    resized: () => goal.again(),
  };
}
