// What is drawn by the drawing library, which is handed over (sigma-parts.ts).
import { Keys, putNode, type DrawnGraph } from "./graph.js";
import { drawn, listen, listenToDrags } from "./drawing-events.js";
import type { Drawing, DrawingEvents } from "./drawing-types.ts";
import {
  liningOf,
  newSigma,
  primitivesFor,
  primitivesOf,
  type Drawn,
  type Library,
} from "./begin-sigma.js";
import { followSize } from "./follow-size.js";
import { labels, named } from "./labels.js";
import { keepSingles } from "./legible.js";
import { contentHeight, type ContentHeight } from "./content-height.js";
import { clickable, marking } from "./marking.js";
import { coversOf } from "./covers.js";
import { dressed } from "./dress.js";
import { striking } from "./struck.js";
import { atFullSize } from "./picture-size.js";
import { pictures } from "./picture.js";
import { mapped } from "./mapped.js";
import { nodeOf } from "./pressed.js";
import { view, type View } from "./view.js";

export type { Drawing, DrawingEvents, Drawn };

// The library's drawing with the view over it, by which it draws things larger and smaller
function make(
  library: Library,
  graph: DrawnGraph,
  container: HTMLElement,
  keys: Keys,
  written: () => Pick<ReturnType<typeof labels>, "ends" | "reach" | "buttons">,
  isDashed: boolean,
) {
  // Sigma asks for it when it is made, before there is a view
  let share: (ratio?: number) => number = () => 1;
  const singles = keepSingles(
    () => share(),
    (key) => sigma.getGraph().hasNode(key),
    (nodes) =>
      sigma.refresh({
        partialGraph: { nodes },
        skipIndexation: true,
        schedule: true,
      }),
  );
  const primitives = primitivesOf(library);
  const lines = clickable(() => sigma.refresh());
  const sigma = newSigma(
    library,
    graph,
    container,
    (ratio) => share(ratio),
    singles.size,
    lines.cursor,
    primitivesFor(primitives, isDashed),
  );
  const buttons = () => written().buttons();
  const seen: View = view(
    sigma,
    keys,
    (whole, again) => written().ends(whole, again !== undefined),
    (...asked) => written().reach(...asked),
    buttons,
    () => content.first(),
  );
  const content = contentHeight(sigma, container, seen, buttons);
  share = seen.share;
  sigma.on("afterRender", () => singles.drawn());
  // Told of the styles before they are drawn: what they need of the drawing is there then
  const lined = striking(
    sigma,
    seen.share,
    liningOf(library, sigma, primitives, isDashed),
  );
  return { sigma, singles, seen, content, lines, lined };
}

// The labels over the library's drawing, written after each time it draws
function write(
  sigma: Drawn,
  container: HTMLElement,
  {
    share,
    middle,
    isScaled,
  }: Pick<ReturnType<typeof view>, "share" | "middle" | "isScaled">,
  events: Pick<DrawingEvents, "onLetters">,
): ReturnType<typeof labels> {
  const written = labels(sigma.createCanvas("labels"), {
    element: container,
    sigma,
    share,
    middle,
    isScaled,
    covers: () => coversOf(container),
    redraw: () => sigma.scheduleRender(),
    remeasure: events.onLetters,
  });
  sigma.on("afterRender", () => written.draw());
  sigma.on("webglContextLost", () => written.clear());
  // While it is dragged the others keep their labels
  sigma.on("nodeDragEnd", () => {
    written.changed();
    sigma.scheduleRender();
  });
  return written;
}

// Its pictures, for which the view and the labels are put back as they were
const picturing = (
  sigma: Drawn,
  seen: Pick<View, "glimpse" | "isScaled" | "bounds">,
  { keep, forPicture, ends }: ReturnType<typeof labels>,
  sight: ReturnType<typeof dressed>["sight"],
): Pick<Drawing, "onDrawn" | "picture"> => {
  const show: View["glimpse"] = (places) => {
    // The glimpse has the labels chosen
    const back = [keep(), seen.glimpse(places)];
    return () => back.forEach((put) => put());
  };
  const full = atFullSize(sigma, seen, show, ends, sight);
  const taken = pictures(sigma, show, full);
  return {
    onDrawn: (listener) => drawn(sigma)(taken.quiet(listener)),
    picture: (...asked) => forPicture(() => taken.take(...asked)),
  };
};

// What has it draw a graph, and the same one in other styles
const showing = (
  { measure }: Pick<ReturnType<typeof view>, "measure">,
  dress: ReturnType<typeof dressed>,
  lined: ReturnType<typeof striking>,
  written: ReturnType<typeof labels>,
  pointed: ReturnType<typeof marking>["pointed"],
  showGraph: ReturnType<typeof listenToDrags>,
  content: Pick<ContentHeight, "shown">,
): Pick<Drawing, "show" | "restyle"> => ({
  show(data, styles, places, movement, runOf) {
    const made = dress.make(data, lined(styles), places, runOf);
    const { apart, inPixels } = movement;
    measure(styles.size, made, apart, inPixels, styles.sized);
    written.moved(movement);
    showGraph(made);
    content.shown(places, movement);
    pointed.shown(!movement.arrived, data.edges);
  },
  restyle(styles) {
    measure(styles.size, undefined, undefined, undefined, styles.sized);
    written.restyled(dress.again(lined(styles)));
  },
});

/** Draws into `container`, whose size it follows. `isDashed`: a line of what it shows first is dashed or dotted */
export function createDrawing(
  container: HTMLElement,
  events: DrawingEvents,
  isDashed: boolean,
  library: Library,
): Drawing {
  const keys = new Keys();
  const dress = dressed(container, keys, () => seen.share());
  // The labels are over the view and come after it
  const made = make(
    library,
    dress.graph(),
    container,
    keys,
    () => written,
    isDashed,
  );
  const { sigma, singles, seen, content, lines, lined } = made;
  const nodeAt = (key: string) => nodeOf(dress.graph(), key);
  const { follow, leave, press, lift, pinch, measure, ...camera } = seen;
  const gestures = listen(sigma, events, nodeAt, { leave, press, lift, pinch });
  const showGraph = listenToDrags(sigma, events, nodeAt);
  const written = write(sigma, container, seen, events);
  const { marks, pointed } = marking(sigma, keys, nodeAt, singles, written);
  sigma.on("afterRender", dress.sight);
  const leaveSize = followSize(sigma, seen, dress, container, written);
  return {
    ...showing({ measure }, dress, lined, written, pointed, showGraph, content),
    takeContent: content.ask,
    ...marks,
    ...camera,
    ...mapped(sigma, keys, seen),
    ...picturing(sigma, seen, written, dress.sight),
    ...named(written, lines.offered),
    place(places, arrived, still, runOf) {
      dress.place(places, runOf);
      written.arrive(arrived);
      pointed.moved(!arrived);
      content.place(places, arrived);
      follow(places, arrived, still);
    },
    put: (id, place) => putNode(dress.graph(), keys.of(id), place),
    setGestures: (...how) => gestures.choose(...how),
    destroy() {
      leaveSize();
      written.destroy();
      sigma.kill();
    },
  };
}
