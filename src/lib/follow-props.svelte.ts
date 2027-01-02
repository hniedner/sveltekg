// What the drawing is told of the props that say how it looks and who points at what, once it is there.
import type { Drawing } from "./drawing-types.ts";
import { knownAs, type GraphData } from "./data.js";
import { labelWayOf } from "./label-way.js";
import { own } from "./own.js";
import type { GraphViewProps } from "./props.ts";
import type { Stage } from "./stage.ts";
import type { GraphEdge, GraphNode } from "./types.ts";
import { marksOf } from "./states.js";

type Props<Node extends GraphNode, Edge extends GraphEdge> = Pick<
  GraphViewProps<Node, Edge>,
  | "spotlight"
  | "pointedNode"
  | "gestures"
  | "draggable"
  | "onnodepoint"
  | "pointedEdge"
  | "onedgepoint"
>;

/** What the component has made of its state and of other props */
interface Made {
  readonly drawing: () => Drawing | undefined;
  /** The same while it is there to be seen */
  readonly seen: () => Drawing | undefined;
  /** And while the browser has not taken it away */
  readonly kept: () => Drawing | undefined;
  readonly visible: () => GraphData;
  readonly selected: () => readonly string[] | undefined;
  readonly selectedEdges: () => readonly string[] | undefined;
  readonly isClickable: () => boolean;
}

// The drawing itself, whichever callback it is: a listener stays while the application gives another one
function followPointed<Node extends GraphNode, Edge extends GraphEdge>(
  props: Props<Node, Edge>,
  seen: Made["seen"],
): void {
  const nodes = $derived(props.onnodepoint && seen());
  $effect(() => nodes?.onPoint((node) => props.onnodepoint?.(own<Node>(node))));
  const lines = $derived(props.onedgepoint && seen());
  $effect(() =>
    lines?.onPointLine((edge) => props.onedgepoint?.(own<Edge>(edge))),
  );
}

/** To be called while the component is made, before the effect that draws: the first picture has them that way */
export function followBefore(
  now: () => [Pick<GraphViewProps, "labels" | "height">, Stage | undefined],
  again: () => void,
): void {
  $effect(() => {
    const [props, stage] = now();
    stage?.drawing.setLabels(labelWayOf(props.labels));
  });
  $effect(() => {
    const [props, stage] = now();
    if (stage?.setHeight(props.height)) again();
  });
}

/** To be called while the component is made, after the effect that draws: these mark what that has drawn */
export function followProps<Node extends GraphNode, Edge extends GraphEdge>(
  given: () => Props<Node, Edge>,
  made: Made,
): void {
  const props = given();
  $effect(() => {
    const selected = made.selected();
    made
      .kept()
      ?.mark(
        ...marksOf(made.visible(), { selected, spotlight: props.spotlight }),
      );
  });
  $effect(() => made.drawing()?.point(knownAs(props.pointedNode)));
  $effect(() =>
    made
      .drawing()
      ?.markLines(
        made.selectedEdges(),
        knownAs(props.pointedEdge) ?? undefined,
      ),
  );
  $effect(() => made.drawing()?.setClickableLines(made.isClickable()));
  $effect(() =>
    made
      .drawing()
      ?.setGestures(props.gestures ?? "drawing", props.draggable ?? true),
  );
  followPointed(props, made.seen);
}
