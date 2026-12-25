import type { GraphData } from "./data.ts";
import type {
  DataIssue,
  EdgeStyle,
  GraphEdge,
  GraphNode,
  GraphStyle,
  GraphTypeLabels,
  NodeShape,
  NodeStyle,
  SomeOf,
} from "./types.ts";

export interface StyleRules {
  readonly graphStyle?: GraphStyle | undefined;
  readonly typeLabels?: GraphTypeLabels | undefined;
  readonly nodeStyle?:
    ((node: GraphNode) => SomeOf<NodeStyle> | undefined) | undefined;
  readonly edgeStyle?:
    ((edge: GraphEdge) => SomeOf<EdgeStyle> | undefined) | undefined;
}

// A field's value that cannot be used, and the node or edge whose callback answered it
type Report = (
  field: string,
  value: unknown,
  of: GraphNode | GraphEdge | undefined,
) => void;

const NODE: NodeStyle = {
  shape: "circle",
  color: "#2563eb",
  size: 10,
  borderColor: "#1e3a8a",
  borderWidth: 0,
};
const EDGE: EdgeStyle = { color: "#6b7280", width: 2, curved: false };

// What the drawing library reads for certain. It takes any other text for black, without a word
const CHANNEL = "\\s*(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\s*";
const ALPHA = "\\s*(?:0|1(?:\\.0+)?|0?\\.\\d+)\\s*";
const COLOR = new RegExp(
  `^(?:#(?:[\\da-f]{3,4}|[\\da-f]{6}|[\\da-f]{8})|rgba?\\(${CHANNEL},${CHANNEL},${CHANNEL}(?:,${ALPHA})?\\))$`,
  "i",
);
const SHAPES: ReadonlySet<unknown> = new Set<NodeShape>([
  "circle",
  "square",
  "diamond",
  "triangle",
  "octagon",
  "rectangle",
]);

// An application may read a style from data it did not check, so a field's type is no proof of its value
// No colour is as long as what somebody may have given for one
const LONG = 200;
const isColor = (value: unknown) =>
  typeof value === "string" && value.length < LONG && COLOR.test(value);
// More covers most of a drawing, and names, which stand clear of all that, take long to be placed; less is not seen. What is reckoned from them, as by dividing one by the other, stays a
// number that way
const THINNEST = 0.01;
const [LARGEST, WIDEST] = [200, 50];
const isUpTo = (most: number) => (value: unknown) =>
  value === 0 ||
  (typeof value === "number" && value >= THINNEST && value <= most);
const isSize = isUpTo(LARGEST);
const USABLE: Readonly<Record<string, (value: unknown) => boolean>> = {
  shape: (value) => SHAPES.has(value),
  color: isColor,
  size: (value) => isSize(value) && value !== 0,
  borderColor: isColor,
  borderWidth: isSize,
  width: isUpTo(WIDEST),
  curved: (value) => typeof value === "boolean",
};

// A style's layers from the lowest to the highest, each with the node or edge whose callback gave it
type Layers<Style> = readonly (readonly [
  SomeOf<Style> | undefined,
  (GraphNode | GraphEdge)?,
])[];

// By name, not from a copy: the reactive fields of a class are accessors, which a spread leaves out
const read = <Style, Field extends keyof Style>(
  layer: SomeOf<Style> | null | undefined,
  field: Field,
) => layer?.[field];

// The fields of a layer that can be used; the others are reported
function usable<Style extends object>(
  fields: readonly (keyof Style & string)[],
  [layer, of]: Layers<Style>[number],
  report: Report,
): Partial<Style> {
  const found: Partial<Style> = {};
  for (const field of fields) {
    const value = read(layer, field);
    if (value === undefined) continue;
    if (USABLE[field](value)) found[field] = value;
    else report(field, value, of);
  }
  return found;
}

const fieldsOf = <Style extends object>(style: Style) =>
  Object.keys(style) as (keyof Style & string)[];

// Field by field, the highest layer that gives a usable value; a field that none gives is left out
const given = <Style extends object>(
  fields: readonly (keyof Style & string)[],
  layers: Layers<Style>,
  report: Report,
): Partial<Style> =>
  layers.reduce<Partial<Style>>(
    (merged, layer) => ({ ...merged, ...usable(fields, layer, report) }),
    {},
  );

const merge = <Style extends object>(
  lowest: Style,
  layers: Layers<Style>,
  report: Report,
): Style => ({ ...lowest, ...given(fieldsOf(lowest), layers, report) });

// Only an entry of the application's own: a type may be named as something every object has
const ofType = <Style>(
  styles: Readonly<Record<string, Style>> | null | undefined,
  type = "",
): Style | undefined =>
  styles && Object.hasOwn(styles, type) ? styles[type] : undefined;

// The function threw for this node or edge
type Failed = (of: GraphNode | GraphEdge, error: unknown) => void;
const rethrow: Failed = (_, error) => {
  throw error;
};

function answerOf<Of extends GraphNode | GraphEdge, Style>(
  callback: ((of: Of) => Style | undefined) | undefined,
  of: Of,
  failed: Failed,
): Style | undefined {
  try {
    return callback?.(of);
  } catch (error) {
    failed(of, error);
    return undefined;
  }
}

export function resolveNodeStyle(
  node: GraphNode,
  { graphStyle, nodeStyle }: StyleRules,
  report: Report,
  failed: Failed = rethrow,
): NodeStyle {
  return merge(
    NODE,
    [
      [graphStyle?.node],
      [ofType(graphStyle?.nodeTypes, node.type)],
      [answerOf(nodeStyle, node, failed), node],
    ],
    report,
  );
}

/** What the application says of an edge, without what is so by default */
export const givenEdgeStyle = (
  edge: GraphEdge,
  { graphStyle, edgeStyle }: StyleRules,
  report: Report,
  failed: Failed = rethrow,
): Partial<EdgeStyle> =>
  given<EdgeStyle>(
    fieldsOf(EDGE),
    [
      [graphStyle?.edge],
      [ofType(graphStyle?.edgeTypes, edge.type)],
      [answerOf(edgeStyle, edge, failed), edge],
    ],
    report,
  );

/** What each state changes */
export interface StateStyles {
  readonly node: Readonly<
    Record<"hovered" | "selected" | "muted", Partial<NodeStyle>>
  >;
  readonly edge: Readonly<
    Record<"hovered" | "muted", Partial<Pick<EdgeStyle, "color" | "width">>>
  >;
}

/** Whether dark lines are seen better on what the graph is drawn on, or light ones */
export type Ground = "light" | "dark";

// What is under the pointer stands out most from the ground, and what is muted least
const statesOn = (hovered: string, muted: string): StateStyles => ({
  node: {
    hovered: { borderColor: hovered, borderWidth: 2 },
    selected: { borderColor: "#f59e0b", borderWidth: 4 },
    muted: { color: muted },
  },
  edge: {
    hovered: { color: hovered },
    muted: { color: muted },
  },
});
const STATES: Record<Ground, StateStyles> = {
  light: statesOn("#111827", "#e5e7eb"),
  dark: statesOn("#f9fafb", "#374151"),
};

// Each state's fields over its default ones
function resolveStates(
  { node, edge }: NonNullable<GraphStyle["states"]>,
  report: Report,
  own: StateStyles,
): StateStyles {
  const ofNode = (state: keyof StateStyles["node"]) => ({
    ...own.node[state],
    ...usable(fieldsOf(NODE), [node?.[state]], report),
  });
  const ofEdge = (state: keyof StateStyles["edge"]) => ({
    ...own.edge[state],
    ...usable<Pick<EdgeStyle, "color" | "width">>(
      ["color", "width"],
      [edge?.[state]],
      report,
    ),
  });
  return {
    node: {
      hovered: ofNode("hovered"),
      selected: ofNode("selected"),
      muted: ofNode("muted"),
    },
    edge: { hovered: ofEdge("hovered"), muted: ofEdge("muted") },
  };
}

/** The styles of a graph's nodes and edges, each in the order of the data */
export interface Styles {
  readonly nodes: readonly NodeStyle[];
  readonly edges: readonly EdgeStyle[];
  /** What of the edges' styles is the application's own */
  readonly given: readonly Partial<EdgeStyle>[];
  /** The radius of a node without a style by its type or of its own */
  readonly size: number;
  readonly states: StateStyles;
  /** The same on a dark ground */
  readonly onDark: StateStyles;
  /** The words for the types of the edges */
  readonly edgeLabels?: Readonly<Record<string, string>> | undefined;
  readonly issues: readonly DataIssue[];
}

export function resolveStyles(
  { nodes, edges }: GraphData,
  rules: StyleRules,
): Styles {
  const issues: DataIssue[] = [];
  const report: Report = (field, value, of) =>
    issues.push({ kind: "unusable-style", field, value, of });
  const failed: Failed = (of, error) =>
    issues.push({ kind: "failed-style", of, error });
  const states = rules.graphStyle?.states ?? {};
  const given = edges.map((edge) =>
    givenEdgeStyle(edge, rules, report, failed),
  );
  return {
    nodes: nodes.map((node) => resolveNodeStyle(node, rules, report, failed)),
    edges: given.map((own) => ({ ...EDGE, ...own })),
    given,
    // What cannot be used in it is told for each node already
    size: merge(NODE, [[rules.graphStyle?.node]], () => undefined).size,
    states: resolveStates(states, report, STATES.light),
    onDark: resolveStates(states, () => undefined, STATES.dark),
    edgeLabels: rules.typeLabels?.edge,
    issues,
  };
}
