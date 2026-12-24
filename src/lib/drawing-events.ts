// What the drawing library tells of the pointer, handed on. It decides nothing, as drawing.ts, and is tested with it in
// browsers.
import { Held } from "./drag.js";
import { Gestures } from "./gestures.js";
import type { SigmaEventPayload, SigmaNodeEventPayload } from "sigma/types";
import type { Drawn } from "./drawing.ts";
import type { Drawing, DrawingEvents, Under } from "./drawing-types.ts";
import type { Target } from "./pointer.ts";
import type { DrawnGraph } from "./graph.ts";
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
    "onPress" | "onFingers" | "onPointer" | "onLift" | "onCancel" | "onMenu"
  >,
): void {
  const fingers = sigma.getTouchCaptor();
  // Before sigma, which drags a node with the same event
  fingers.prependListener("touchmove", (event) =>
    events.onFingers(event.touches, () => event.preventSigmaDefault()),
  );
  sigma
    .getMouseCaptor()
    .on("mousemovebody", (event) =>
      events.onPointer(() => event.preventSigmaDefault()),
    );
  fingers.on("touchup", () => events.onLift());
  sigma
    .getContainer()
    .addEventListener("pointercancel", () => events.onCancel());
  const edgeOf = (key: string) =>
    sigma.getGraph().getEdgeAttribute(key, "edge");
  const press = ({ event }: SigmaEventPayload, under: Under) =>
    events.onPress(event, under, event.original);
  const menu = ({ event }: SigmaEventPayload, under: Under) =>
    events.onMenu(under, event.original);
  sigma.on("downNode", (on) => press(on, { node: nodeAt(on.node) }));
  sigma.on("downEdge", (on) => press(on, { edge: edgeOf(on.edge) }));
  sigma.on("downStage", (on) => press(on, {}));
  sigma.on("rightClickNode", (on) => menu(on, { node: nodeAt(on.node) }));
  sigma.on("rightClickEdge", (on) => menu(on, { edge: edgeOf(on.edge) }));
  sigma.on("rightClickStage", (on) => menu(on, {}));
}

// What the wheel and fingers do to the view
function shareGestures(
  sigma: Drawn,
  { leave, pinch }: Pick<View, "leave" | "pinch">,
): Gestures {
  const gestures = new Gestures((settings) => sigma.setSettings(settings));
  // Before sigma, whose canvases lie in the container
  sigma
    .getContainer()
    .addEventListener(
      "pointerdown",
      ({ pointerType }) => gestures.pointer(pointerType),
      { capture: true },
    );
  // Not stopped: sigma leaves out some of the wheel's events and lets the zoom of an earlier one go on
  sigma.getMouseCaptor().on("wheel", (event) => gestures.take(event, leave));
  sigma
    .getTouchCaptor()
    .on("touchmove", (event) => gestures.take(event, () => pinch(event)));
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
  keepFocus(sigma.getContainer());
  listenToPresses(sigma, nodeAt, {
    ...events,
    onPress(at, under, original) {
      gestures.hold({ original }, view.release);
      events.onPress(at, under, original);
    },
  });
  const click =
    <Payload extends SigmaEventPayload>(target: (payload: Payload) => Target) =>
    (payload: Payload) =>
      events.onClick(target(payload), payload.event, payload.event.original);
  const double =
    <Payload extends SigmaEventPayload>(target: (payload: Payload) => Target) =>
    (payload: Payload) => {
      const { event } = payload;
      events.onDouble(target(payload), event, event.original, () =>
        payload.preventSigmaDefault(),
      );
      gestures.double(event, view.leave);
    };
  const node = (payload: SigmaNodeEventPayload) => nodeAt(payload.node)!;
  const onEdge = () => "edge" as const;
  const beside = () => "background" as const;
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
