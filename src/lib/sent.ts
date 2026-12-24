// Where the view is sent, and how it goes along while the nodes move.
import type { CameraState } from "sigma/types";
import { fitter, unitOf, type Reach } from "./fit-some.js";
import type { Keys } from "./graph.ts";
import type { Places } from "./layout/place.ts";
import { WHOLE } from "./measure.js";
import type { Mover } from "./mover.ts";
import { isLost, lookOf, type Look } from "./keep.js";
import { middleOf, PADDING, zoomOf } from "./room.js";
import type { Scaled, Seen } from "./view.ts";

// In frames, a quarter of a second: nobody has yet looked at a picture that moved for less
const SHORT = 15;

// Has the view go along with the nodes, which stand at these places by now
function follower(sigma: Seen, { jump, glide }: Mover, measured: Scaled) {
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
    jump(WHOLE);
  };
  // It is whole by now, and is seen so at the end
  const glideFrom = ({ middle, zoom }: Look) => {
    const ratio = unitOf(sigma) / zoom;
    measured.limit(ratio);
    jump({ ...sigma.graphToFramedGraph(middle), ratio });
    glide(WHOLE);
  };
  return {
    whole,
    /** Shows it whole again, from this look at it if there is one */
    back(this: void, places: Places, look: Look | undefined) {
      whole(places);
      if (look) glideFrom(look);
      else measured.limit();
    },
    first(places: Places) {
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
      const isSame = sigma.getCustomBBox()!.x[1] === plain.x[1];
      if (isSame || frames <= SHORT) return;
      const zoom = zoomOf(plain, sigma.getDimensions());
      glideFrom({ middle: middleOf(plain)!, zoom });
    },
    wholeAgain: () => whole(shown),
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

function goals(sigma: Seen) {
  const sides = () => Object.values(sigma.getDimensions()).join(" ");
  let now = NOWHERE;
  // The sides of the view when it was sent there
  let seenIn = "";
  return {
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

const isAll = ({ x, y, ratio }: CameraState) =>
  x === WHOLE.x && y === WHOLE.y && ratio === WHOLE.ratio;

// For more than what is left free around the graph
const hasRoom = (sigma: Seen) => {
  const { width, height } = sigma.getDimensions();
  return Math.min(width, height) > 2 * PADDING;
};

// The whole graph in view, also after changes of it
function wholes(
  sigma: Seen,
  { state }: Mover,
  measured: Scaled,
  goes: ReturnType<typeof follower>,
  { now, set }: ReturnType<typeof goals>,
) {
  const whole = { isWhole: true, follow: goes.whole, again: goes.wholeAgain };
  // The graph has been changed since it was shown whole: its box stays as it is, or all would move on the screen
  let held = false;
  // To be called once the nodes have arrived: a view that nobody has moved shows the graph whole again, if it does not by now
  const keep = (places: Places, still?: boolean) => {
    if (!isAll(state())) return set({});
    // Without a size once it has one
    if (!hasRoom(sigma))
      return set({ ...kept, again: () => keep(places, true) });
    set(kept);
    if (!isLost(sigma, measured, places, lookOf(sigma, state()))) return;
    held = false;
    set(whole);
    const from = lookOf(sigma, sigma.getCamera().getState());
    goes.back(places, still ? undefined : from);
  };
  const kept = { isWhole: true, arrive: keep };
  /** It goes with nothing */
  const hold = () => set(now().isWhole ? kept : {});
  return {
    isHeld: () => held,
    hold,
    shown: {
      fit(this: void, places: Places) {
        held = false;
        set(whole);
        goes.first(places);
        measured.limit();
      },
      stay(this: void, isEarly?: boolean) {
        hold();
        // The end that is told first is not that of the change
        if (isEarly && now().isWhole) set({ ...kept, arrive: hold });
        held = true;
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
) {
  const { jump, glide } = moves;
  const goes = follower(sigma, moves, measured);
  const { close, fitted } = aimer(sigma, keys, moves, measured, reach);
  const goal = goals(sigma);
  const { now, set, resized } = goal;
  const { isHeld, hold, shown } = wholes(sigma, moves, measured, goes, goal);
  const send = (to: () => State, move: Mover["jump"], isKept: boolean) => {
    const go = (by: Mover["jump"]) => () => {
      const state = to();
      if (state) by(state);
    };
    go(move)();
    set({
      ...(isHeld() ? { arrive: go(move) } : { follow: goes.with(go(jump)) }),
      ...(isKept && { again: go(jump) }),
    });
  };
  return {
    ...shown,
    stop: () => set({}),
    hold,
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
