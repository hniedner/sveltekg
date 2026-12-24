// What the drawing library tells of the pointer, handed on. It decides nothing, as drawing.ts, and is tested with it in
// browsers.
import { Held } from "./drag.js";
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
  letGoOutside(sigma);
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

// Sigma (4.1.2) has a dragged node hovered to the end of the drag, and looks for what is under the pointer no more once
// that has left the drawing: let go out there, the node would stay hovered
function letGoOutside(sigma: Drawn): void {
  let isOutside = false;
  sigma.on("leaveStage", () => (isOutside = true));
  sigma.on("enterStage", () => (isOutside = false));
  sigma.on("nodeDragEnd", ({ node }) => {
    if (isOutside) sigma.setNodeState(node, { isHovered: false });
  });
}

// Or the browser would take the focus away after a press has given it
const keepFocus = (container: HTMLElement) =>
  container.addEventListener("mousedown", (event) => event.preventDefault());

function listenToPresses(
  sigma: Drawn,
  nodeAt: NodeAt,
  events: Pick<
    DrawingEvents,
    "onPress" | "onFingers" | "onPointer" | "onLift" | "onMenu"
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

export function listen(
  sigma: Drawn,
  events: DrawingEvents,
  nodeAt: NodeAt,
  { leave, release, pinch }: Pick<View, "leave" | "release" | "pinch">,
): void {
  // Not stopped: sigma leaves out some of the wheel's events and lets the zoom of an earlier one go on
  sigma.getMouseCaptor().on("wheel", leave);
  sigma.getTouchCaptor().on("touchmove", pinch);
  keepFocus(sigma.getContainer());
  listenToPresses(sigma, nodeAt, {
    ...events,
    onPress(...what) {
      release();
      events.onPress(...what);
    },
  });
  const click =
    <Payload extends SigmaEventPayload>(target: (payload: Payload) => Target) =>
    (payload: Payload) =>
      events.onClick(target(payload), payload.event, payload.event.original);
  const double =
    <Payload extends SigmaEventPayload>(target: (payload: Payload) => Target) =>
    (payload: Payload) =>
      events.onDouble(
        target(payload),
        payload.event,
        payload.event.original,
        () => payload.preventSigmaDefault(),
      );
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
}

/** Calls a listener after each time the graph is drawn */
export const drawn =
  (sigma: Drawn): Drawing["onDrawn"] =>
  (listener) => {
    sigma.on("afterRender", listener);
    return () => void sigma.off("afterRender", listener);
  };
