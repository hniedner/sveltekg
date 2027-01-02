// Where the view is sent, and how it goes along while the nodes move.
import type { CameraState } from "sigma/types";
import { fitter, unitOf, type Reach } from "./fit-some.js";
import type { Keys } from "./graph.ts";
import type { Places } from "./layout/place.ts";
import { WHOLE } from "./measure.js";
import type { Mover } from "./mover.ts";
import { keeper, lookOf, type Aim, type Begins, type Look } from "./keep.js";
import { middleOf, zoomOf } from "./room.js";
import type { Scaled, Seen } from "./view.ts";

// In frames, a quarter of a second: nobody has yet looked at a picture that moved for less
const SHORT = 15;

// Where the view begins may be another place than the whole, of a graph that is higher than it
function homeOf(first: Begins, limit: Scaled["limit"]) {
  let isFirst = false;
  // What it showed when the graph changed, where it stays
  let look: Aim | undefined;
  return {
    begin(this: void, isNew: boolean) {
      isFirst = isNew;
      look = undefined;
    },
    hold: (now: Look) => (look = now),
    /** In another size of the view it is as large as that has room for */
    loosen(this: void) {
      look &&= { middle: look.middle };
    },
    home(this: void) {
      const to = isFirst ? first(look) : WHOLE;
      // The limit may be that of the graph before
      if (to !== WHOLE) limit(to.ratio);
      return to;
    },
  };
}

// From a look at a graph that is shown where the view begins by now, and is seen so at the end
const glider =
  (
    sigma: Seen,
    { jump, glide }: Pick<Mover, "jump" | "glide">,
    measured: Scaled,
    home: () => Partial<CameraState>,
  ) =>
  ({ middle, zoom }: Look) => {
    const ratio = unitOf(sigma, { cameraState: WHOLE }) / zoom;
    measured.limit(ratio);
    jump({ ...sigma.graphToFramedGraph(middle), ratio });
    glide(home());
  };

// Has the view go along with the nodes, which stand at these places by now
function follower(
  sigma: Seen,
  { jump, glide }: Mover,
  measured: Scaled,
  { begin, hold, loosen, home }: ReturnType<typeof homeOf>,
) {
  let shown: Places = new Map();
  // Since the graph was first shown whole
  let frames = 0;
  const draw = (places: Places, isWhole: boolean) => {
    measured.prepare(places, isWhole);
    sigma.refresh();
  };
  const whole = (places: Places) => {
    frames += 1;
    shown = places;
    draw(places, true);
    jump(home());
  };
  const glideFrom = glider(sigma, { jump, glide }, measured, home);
  return {
    whole,
    /** Shows it whole again, on a glide from what is seen of it now unless it is to be still */
    back(this: void, places: Places, still?: boolean) {
      const look = hold(lookOf(sigma, sigma.getCamera().getState()));
      whole(places);
      if (still) measured.limit();
      else glideFrom(look);
    },
    first(places: Places, isNew: boolean) {
      frames = 0;
      begin(isNew);
      whole(places);
    },
    /**
     * The labels of nodes that have arrived need room beside the graph: from where it is whole without that it glides
     * there, if the nodes have moved for long enough to be looked at
     */
    glideWhole(this: void, places: Places) {
      const plain = measured.prepare(places, false);
      whole(places);
      const { x, y } = sigma.getCustomBBox()!;
      const isSame = x[1] === plain.x[1] && y[1] === plain.y[1];
      if (isSame || frames <= SHORT) return;
      const zoom = zoomOf(plain, sigma.getDimensions());
      glideFrom({ middle: middleOf(plain)!, zoom });
    },
    wholeAgain: () => (loosen(), whole(shown)),
    /** The places that it showed whole last */
    shown: () => shown,
    /** `go` is called once the graph is drawn with the nodes at these places */
    with: (go: () => void) => (places: Places) => {
      draw(places, false);
      go();
    },
  };
}

type State = Partial<CameraState> | undefined;

// Where the camera is to be for nodes, those of them that are drawn by then
function aimer(
  sigma: Seen,
  keys: Keys,
  { aim }: Mover,
  measured: Scaled,
  reach: Reach,
) {
  const fitted = fitter(sigma, measured, reach);
  const drawn = (ids: readonly string[]) =>
    ids.map((id) => keys.of(id)).filter((key) => sigma.getGraph().hasNode(key));
  return {
    /** Close to a node, or closer if the view is that already */
    close(this: void, id: string): State {
      const [key] = drawn([id]);
      return key === undefined
        ? undefined
        : {
            ...sigma.graphToFramedGraph(
              sigma.getGraph().getNodeAttributes(key),
            ),
            ratio: Math.min(aim().ratio, measured.near()),
          };
    },
    /** With all in view */
    fitted(this: void, ids: readonly string[]): State {
      const there = drawn(ids);
      return there.length > 0 ? fitted(there) : undefined;
    },
  };
}

const nowhere = () => undefined;
// What the view was sent to: it stays with that until it is sent somewhere else or the user moves it
const NOWHERE = {
  /** The whole graph, or what of it was in view when it was changed */
  isWhole: false,
  /** The nodes have moved */
  follow: nowhere as (places: Places) => void,
  /** They are where they belong */
  arrive: nowhere as (places: Places, still?: boolean) => void,
  /** The view has another size */
  again: nowhere as () => void,
};

// The box of the whole graph
function boxed(sigma: Seen) {
  // The graph has been changed since it was shown whole: its box stays as it is, or all would move on the screen
  let held = false;
  // The view was sent to some of the nodes since. A user who moves it by hand leaves this as it is
  let isLeft = false;
  return {
    isHeld: () => held,
    hold(this: void) {
      held = true;
    },
    /** `go` tells where the view is to be, for which it asks for names. The whole graph may be what these nodes need */
    leave(this: void, go: () => State): State {
      isLeft = true;
      const state = go();
      isLeft = state !== WHOLE;
      return state;
    },
    /** The graph is shown whole as it is now */
    renew(this: void) {
      held = isLeft = false;
    },
    middle: () =>
      held && isLeft ? undefined : middleOf(sigma.getCustomBBox()),
  };
}

function goals(sigma: Seen) {
  const sides = () => Object.values(sigma.getDimensions()).join(" ");
  let now = NOWHERE;
  // The sides of the view when it was sent there
  let seenIn = "";
  return {
    box: boxed(sigma),
    now: () => now,
    set(this: void, goal: Partial<typeof NOWHERE>) {
      seenIn = sides();
      now = { ...NOWHERE, ...goal };
    },
    resized(this: void) {
      if (seenIn === sides()) return;
      seenIn = sides();
      now.again();
    },
  };
}

// What waits while a button or a finger is on the drawing: it would take that away from under them
function waiting() {
  let isPressed = false;
  let due: () => void = nowhere;
  return {
    /** `next` is due when it is let go, if nothing else is by then */
    press(this: void, next: () => void) {
      isPressed = true;
      if (due === nowhere) due = next;
    },
    lift(this: void) {
      const go = due;
      isPressed = false;
      due = nowhere;
      go();
    },
    /** At once, or when it is let go, in place of what waits by now */
    then(this: void, go: () => void) {
      if (isPressed) due = go;
      else go();
    },
    drop(this: void) {
      due = nowhere;
    },
  };
}

// The whole graph in view, also after changes of it
function wholes(
  sigma: Seen,
  { state, isGliding }: Mover,
  measured: Scaled,
  goes: ReturnType<typeof follower>,
  { now, set, box }: ReturnType<typeof goals>,
) {
  const { press, lift, then, drop } = waiting();
  const isDue = keeper(sigma, measured, state);
  const whole = { isWhole: true, follow: goes.whole, again: goes.wholeAgain };
  // A press has stopped it on its way there
  let isMidway = false;
  // A view that nobody has moved shows the graph whole again, if it does not by now
  const look = (places: Places, still?: boolean) => {
    if (!now().isWhole) return;
    // Without a size once it has one
    set({ ...kept, again: () => keep(places, true) });
    if (!isDue(places, isMidway)) return;
    isMidway = false;
    box.renew();
    set(whole);
    goes.back(places, still);
  };
  // To be called once the nodes have arrived
  const keep = (places: Places, still?: boolean) =>
    then(() => look(places, still));
  const kept = { isWhole: true, arrive: keep };
  // It goes with nothing
  const hold = () => set(now().isWhole ? kept : {});
  return {
    /** The user takes hold of it, which is no move yet */
    press(this: void) {
      const { isWhole, again } = now();
      isMidway ||= isWhole && isGliding();
      set({ ...(isWhole && kept), again });
      press(isMidway ? () => look(goes.shown()) : nowhere);
    },
    shown: {
      lift,
      fit(this: void, places: Places, isNew = false) {
        isMidway = false;
        box.renew();
        drop();
        set(whole);
        goes.first(places, isNew);
        measured.limit();
      },
      stay(this: void, isEarly?: boolean) {
        drop();
        hold();
        // The end that is told first is not that of the change
        if (isEarly && now().isWhole) set({ ...kept, arrive: hold });
        box.hold();
      },
    },
  };
}

/** Sends the view somewhere and has it go along while the nodes move */
export function sender(
  sigma: Seen,
  keys: Keys,
  moves: Mover,
  measured: Scaled,
  reach: Reach,
  first: Begins = () => WHOLE,
) {
  const { jump, glide } = moves;
  const goes = follower(sigma, moves, measured, homeOf(first, measured.limit));
  const { close, fitted } = aimer(sigma, keys, moves, measured, reach);
  const goal = goals(sigma);
  const { now, set, resized, box } = goal;
  const { press, shown } = wholes(sigma, moves, measured, goes, goal);
  const send = (to: () => State, move: Mover["jump"], isKept: boolean) => {
    const go = (by: Mover["jump"]) => () => {
      const state = box.leave(to);
      if (state) by(state);
    };
    go(move)();
    set({
      ...(box.isHeld()
        ? { arrive: go(move) }
        : { follow: goes.with(go(jump)) }),
      ...(isKept && { again: go(jump) }),
    });
  };
  return {
    ...shown,
    middle: box.middle,
    stop: () => set({}),
    press,
    jumpTo: (id: string) => send(() => close(id), jump, false),
    glideTo: (id: string) => send(() => close(id), glide, false),
    fitTo: (ids: readonly string[], still: boolean) =>
      send(() => fitted(ids), still ? jump : glide, true),
    follow(places: Places, arrived?: boolean, still?: boolean) {
      const isGlide = arrived && !still && now().follow === goes.whole;
      (isGlide ? goes.glideWhole : now().follow)(places);
      if (!arrived) return;
      // Not in each frame: another limit of the view has all drawn once more
      measured.measure();
      now().arrive(places, still);
    },
    resized,
  };
}
