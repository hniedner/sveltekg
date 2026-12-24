// What the drawing library tells of the pointer, handed on. It decides nothing, as drawing.ts, and is tested with it in
// browsers.
import { Held } from "./drag.js";
import { Gestures } from "./gestures.js";
import { PenTouches } from "./pen-touches.js";
import type { SigmaEventPayload, SigmaNodeEventPayload } from "sigma/types";
import type { Drawn } from "./drawing.ts";
import type { Drawing, DrawingEvents, Under } from "./drawing-types.ts";
import type { Target } from "./pointer.ts";
import type { DrawnGraph } from "./graph.ts";
import type { Place } from "./layout/place.ts";
import type { GraphNode } from "./types.ts";
import type { View } from "./view.ts";

type NodeAt = (key: string) => GraphNode | undefined;

/** Answers with what shows another graph, in which a node that is dragged may be gone */
export function listenToDrags(
  sigma: Drawn,
  events: DrawingEvents,
  nodeAt: NodeAt,
): (next: DrawnGraph) => void {
  const held = new Held();
  // Sigma would move a dragged node in the graph it was made with, not in the one it shows since (4.1.2). It is told to
  // leave the node alone (newSigma), and the node is moved by its id
  sigma.on("nodeDragStart", (payload) => {
    held.take(payload.node);
    events.onDragStart(
      nodeAt(payload.node),
      sigma.viewportToGraph(payload.event),
      () => {
        held.lift();
        payload.preventSigmaDefault();
      },
    );
  });
  sigma.on("nodeDrag", ({ node, event }) =>
    events.onDrag(nodeAt(node), sigma.viewportToGraph(event)),
  );
  const [mouse, fingers] = [sigma.getMouseCaptor(), sigma.getTouchCaptor()];
  mouse.on("mousedown", () => held.press());
  fingers.on("touchdown", () => held.press());
  mouse.on("mousemovebody", (event) => held.move(event));
  mouse.on("mouseup", () => held.lift());
  fingers.on("touchmove", (event) => held.move(event));
  fingers.on("touchup", () => held.lift());
  return (next) => {
    held.leave(sigma.getGraph(), next);
    sigma.setGraph(next);
  };
}

// Or the browser would take the focus away after a press has given it
const keepFocus = (container: HTMLElement) =>
  container.addEventListener("mousedown", (event) => event.preventDefault());

function listenToPresses(
  sigma: Drawn,
  nodeAt: NodeAt,
  events: Pick<
    DrawingEvents,
    "onFingers" | "onPointer" | "onLift" | "onCancel" | "onMenu"
  > & {
    onPress(at: Place, under: Under, event: MouseEvent | TouchEvent): void;
  },
): void {
  const fingers = sigma.getTouchCaptor();
  // Before sigma, which drags a node with the same event
  fingers.prependListener("touchmove", (event) =>
    events.onFingers(
      event.touches,
      () => event.preventSigmaDefault(),
      () => event.original.preventDefault(),
    ),
  );
  const mouse = sigma.getMouseCaptor();
  mouse.on("mousemovebody", (event) =>
    events.onPointer(() => event.preventSigmaDefault()),
  );
  fingers.on("touchup", () => events.onLift());
  sigma.getContainer().addEventListener("pointercancel", (event) => {
    events.onCancel();
    // Of a pen sigma does not hear it (4.1.2), and the mouse would drag on. A copy, which is on nothing, is no click
    mouse.handleUp(new PointerEvent("pointerup", event));
  });
  const edgeOf = (key: string) =>
    sigma.getGraph().getEdgeAttribute(key, "edge");
  const press = ({ event }: SigmaEventPayload, under: Under) =>
    events.onPress(event, under, event.original);
  const menu = ({ event }: SigmaEventPayload, under: Under) =>
    events.onMenu(under, event.original);
  sigma.on("downNode", (on) => {
    const now = () => nodeAt(on.node);
    press(on, { node: now(), now });
  });
  sigma.on("downEdge", (on) => press(on, { edge: edgeOf(on.edge) }));
  sigma.on("downStage", (on) => press(on, {}));
  sigma.on("rightClickNode", (on) => menu(on, { node: nodeAt(on.node) }));
  sigma.on("rightClickEdge", (on) => menu(on, { edge: edgeOf(on.edge) }));
  sigma.on("rightClickStage", (on) => menu(on, {}));
}

// Before sigma, whose canvases lie in the container
function listenToPens(sigma: Drawn, again: () => void): void {
  const pens = new PenTouches((pen) => {
    // A copy, which is on nothing, is no click
    sigma.getMouseCaptor().handleUp(new PointerEvent("pointerup", pen));
    again();
  });
  const container = sigma.getContainer();
  const first = { capture: true };
  container.addEventListener("pointerdown", (event) => pens.down(event), first);
  container.addEventListener("pointerup", () => pens.up(), first);
  container.addEventListener("touchstart", (event) => pens.touch(event), first);
}

// What the wheel and fingers do to the view
function shareGestures(
  sigma: Drawn,
  view: Pick<View, "leave" | "pinch">,
): Gestures {
  const gestures = new Gestures((settings) => sigma.setSettings(settings));
  const [container, mouse] = [sigma.getContainer(), sigma.getMouseCaptor()];
  // Before sigma, whose canvases lie in the container
  container.addEventListener(
    "pointerdown",
    (event) => gestures.pointer(event),
    { capture: true },
  );
  // Not stopped: sigma leaves out some of the wheel's events and lets the zoom of an earlier one go on
  mouse.on("wheel", (event) => gestures.take(event, view.leave));
  // A pen. The view has heard of the mouse by its press
  mouse.on("mousemovebody", (event) => gestures.take(event, () => undefined));
  sigma
    .getTouchCaptor()
    .on("touchmove", (event) => gestures.fingers(event, view));
  return gestures;
}

/** Answers with what is told whose the gestures are */
export function listen(
  sigma: Drawn,
  events: DrawingEvents,
  nodeAt: NodeAt,
  view: Pick<View, "leave" | "release" | "pinch">,
): Gestures {
  const gestures = shareGestures(sigma, view);
  listenToPens(sigma, () => events.onAgain());
  keepFocus(sigma.getContainer());
  listenToPresses(sigma, nodeAt, {
    ...events,
    onPress(at, under, original) {
      const waits = gestures.hold({ original }, view.release);
      events.onPress(at, under, original, waits);
    },
  });
  const click =
    <Payload extends SigmaEventPayload>(target: (payload: Payload) => Target) =>
    (payload: Payload) =>
      events.onClick(target(payload), payload.event.original);
  const double =
    <Payload extends SigmaEventPayload>(target: (payload: Payload) => Target) =>
    (payload: Payload) => {
      const { event } = payload;
      events.onDouble(target(payload), event.original, () =>
        payload.preventSigmaDefault(),
      );
      gestures.double(event, view.leave);
    };
  const node = (payload: SigmaNodeEventPayload) => nodeAt(payload.node)!;
  const onEdge = () => "edge" as const;
  const beside = () => "background" as const;
  // Or the view might take away what the user has put there
  sigma.on("nodeDrag", view.leave);
  sigma.on("clickNode", click(node));
  sigma.on("clickEdge", click(onEdge));
  sigma.on("clickStage", click(beside));
  sigma.on("doubleClickNode", double(node));
  sigma.on("doubleClickEdge", double(onEdge));
  sigma.on("doubleClickStage", double(beside));
  sigma.on("webglContextLost", () => events.onLost());
  sigma.on("webglContextRestored", () => events.onRestored());
  return gestures;
}

/** Calls a listener after each time the graph is drawn */
export const drawn =
  (sigma: Drawn): Drawing["onDrawn"] =>
  (listener) => {
    sigma.on("afterRender", listener);
    return () => void sigma.off("afterRender", listener);
  };
