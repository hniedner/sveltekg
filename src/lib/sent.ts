// Where the view is sent, and how it goes along while the nodes move.
import type { CameraState } from "sigma/types";
import { fitter, unitOf, type Reach } from "./fit-some.js";
import type { Keys } from "./graph.ts";
import type { Places } from "./layout/place.ts";
import { WHOLE } from "./measure.js";
import type { Mover } from "./mover.ts";
import { zoomOf } from "./room.js";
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
  return {
    whole,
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
      const [x, y] = [plain.x, plain.y].map(([from, to]) => (from + to) / 2);
      const ratio = unitOf(sigma) / zoomOf(plain, sigma.getDimensions());
      jump({ ...sigma.graphToFramedGraph({ x, y }), ratio });
      glide(WHOLE);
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
  /** The nodes have moved */
  follow: nowhere as (places: Places) => void,
  /** They are where they belong */
  arrive: nowhere as () => void,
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
  const { now, set, resized } = goals(sigma);
  // The graph has been changed since it was shown whole: its box stays as it is, or all would move on the screen
  let held = false;
  const send = (to: () => State, move: Mover["jump"], isKept: boolean) => {
    const go = (by: Mover["jump"]) => () => {
      const state = to();
      if (state) by(state);
    };
    go(move)();
    set({
      ...(held ? { arrive: go(move) } : { follow: goes.with(go(jump)) }),
      ...(isKept && { again: go(jump) }),
    });
  };
  return {
    stop: () => set({}),
    fit(places: Places) {
      held = false;
      set({ follow: goes.whole, again: goes.wholeAgain });
      goes.first(places);
      measured.limit();
    },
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
      now().arrive();
    },
    stay() {
      set({});
      held = true;
    },
    resized,
  };
}
