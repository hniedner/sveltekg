import type { Sized } from "./box/drawn.ts";
import { givenOf, quiet, type GraphData } from "./data.js";
import { written } from "./label-text.js";
import { sideOf, type Ground, type Sided } from "./ground.js";
import { rulesIn, type Ruled } from "./rules.js";
import {
  EDGE,
  fieldsOf,
  NODE,
  read,
  usable,
  type Layers,
  type Report,
} from "./style-fields.js";
import { typeLabelsOf } from "./type-labels.js";
import type {
  DataIssue,
  EdgeStyle,
  GraphEdge,
  GraphNode,
  GraphStyle,
  GraphTypeLabels,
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
  /** What is so for all and by type alone, as the legend shows types: rules by column are not looked at */
  readonly typesOnly?: boolean | undefined;
  /** The data with what is hidden, where that is more: a rule may be about nothing that is shown */
  readonly all?: GraphData | undefined;
}

// Field by field, the highest layer that gives a usable value; a field that none gives is left out
const given = <Style extends object>(
  fields: readonly (keyof Style & string)[],
  layers: Layers<Style>,
  report: Report,
): Partial<Style> =>
  layers.reduce<Partial<Style>>(
    // Most say nothing, of each of thousands of nodes
    (merged, layer) =>
      layer[0] ? { ...merged, ...usable(fields, layer, report) } : merged,
    {},
  );

const merge = <Style extends object>(
  lowest: Style,
  layers: Layers<Style>,
  report: Report,
): Style => ({ ...lowest, ...given(fieldsOf(lowest), layers, report) });

// Only an entry of the application's own: a type may be named as something every object has
export const ofType = <Style>(
  styles: Readonly<Record<string, Style>> | null | undefined,
  type = "",
  report: Report,
): Style | undefined => {
  const name = givenOf(type);
  return styles && quiet(() => Object.hasOwn(styles, name))
    ? read(styles, name, report)
    : undefined;
};

type Places = Pick<GraphStyle, "nodeTypes" | "edgeTypes">;
type StyleIn<Place extends keyof Places> = NonNullable<Places[Place]>[string];
type StylesIn<Place extends keyof Places> =
  Readonly<Record<string, StyleIn<Place>>> | undefined;

// The style of a type, whose faults are told with the type
const typeLayer = <Place extends keyof Places>(
  graphStyle: GraphStyle | undefined,
  place: Place,
  type = "",
  report: Report,
) =>
  [
    ofType(read(graphStyle, place, report) as StylesIn<Place>, type, report),
    undefined,
    (field: string, value: unknown) => {
      const name = written(String(givenOf(type)));
      report(`${place}.${name}.${field}`, value, undefined);
    },
  ] as const;

// The function threw for this node or edge
type Failed = (of: GraphNode | GraphEdge, error: unknown) => void;
const rethrow: Failed = (_, error) => {
  throw error;
};

// Its fields are read here too, for one that throws fails as the function does
function answerOf<Of extends GraphNode | GraphEdge, Style extends object>(
  callback: ((of: Of) => SomeOf<Style> | undefined) | undefined,
  of: Of,
  fields: readonly (keyof Style & string)[],
  failed: Failed,
): SomeOf<Style> | undefined {
  try {
    const answer = callback?.(of);
    if (!answer) return undefined;
    return Object.fromEntries(
      fields.map((field) => [field, answer[field]]),
    ) as SomeOf<Style>;
  } catch (error) {
    failed(of, error);
    return undefined;
  }
}

const ruledByNone = () => undefined;

export function resolveNodeStyle(
  node: GraphNode,
  { graphStyle, nodeStyle }: StyleRules,
  report: Report,
  failed: Failed = rethrow,
  ruled: Ruled<NodeStyle> = ruledByNone,
): NodeStyle {
  return merge(
    NODE,
    [
      [read(graphStyle, "node", report)],
      typeLayer(graphStyle, "nodeTypes", node.type, report),
      [ruled(node)],
      [answerOf(nodeStyle, node, fieldsOf(NODE), failed), node],
    ],
    report,
  );
}

// What the application says of an edge, without what is so by default
const givenEdgeStyle = (
  edge: GraphEdge,
  { graphStyle, edgeStyle }: StyleRules,
  report: Report,
  failed: Failed,
  ruled: Ruled<EdgeStyle>,
): Partial<EdgeStyle> =>
  given<EdgeStyle>(
    fieldsOf(EDGE),
    [
      [read(graphStyle, "edge", report)],
      typeLayer(graphStyle, "edgeTypes", edge.type, report),
      [ruled(edge)],
      [answerOf(edgeStyle, edge, fieldsOf(EDGE), failed), edge],
    ],
    report,
  );

type KindStyle = StyleIn<"edgeTypes">;
type Marked = Pick<KindStyle, "mark">;

// Read from the style of its type alone: a mark says something of a kind, not of one edge
const markOf = (
  { type }: GraphEdge,
  { graphStyle }: StyleRules,
  report: Report,
): Marked =>
  usable<KindStyle>(
    ["mark"],
    typeLayer(graphStyle, "edgeTypes", type, report),
    report,
  );

/** What each state changes */
export interface StateStyles {
  readonly node: Readonly<
    Record<"hovered" | "selected" | "muted", Partial<Sided<NodeStyle>>>
  >;
  readonly edge: Readonly<
    Record<
      "hovered" | "selected" | "muted",
      Partial<Sided<Pick<EdgeStyle, "color" | "width">>>
    >
  >;
}

// What is under the pointer stands out most from the ground, and what is muted least
const statesOn = (
  hovered: string,
  muted: string,
  selected: string,
): StateStyles => ({
  node: {
    hovered: { borderColor: hovered, borderWidth: 2 },
    selected: { borderColor: selected, borderWidth: 4 },
    muted: { color: muted },
  },
  edge: {
    hovered: { color: hovered },
    selected: { color: selected, width: 4 },
    muted: { color: muted },
  },
});
// The amber of a selected node is darker on a light ground, to stand out 3 to 1 from it
const STATES: Record<Ground, StateStyles> = {
  light: statesOn("#111827", "#e5e7eb", "#d97706"),
  dark: statesOn("#f9fafb", "#374151", "#f59e0b"),
};

const inStates = <OfNode, OfEdge>(
  ofNode: (state: keyof StateStyles["node"]) => OfNode,
  ofEdge: (state: keyof StateStyles["edge"]) => OfEdge,
) => ({
  node: {
    hovered: ofNode("hovered"),
    selected: ofNode("selected"),
    muted: ofNode("muted"),
  },
  edge: {
    hovered: ofEdge("hovered"),
    selected: ofEdge("selected"),
    muted: ofEdge("muted"),
  },
});

// What the application says of the states, read once for both grounds
function givenStates(states: GraphStyle["states"], report: Report) {
  const node = read(states, "node", report);
  const edge = read(states, "edge", report);
  const ofNode = (state: keyof StateStyles["node"]) =>
    usable<NodeStyle>(fieldsOf(NODE), [read(node, state, report)], report);
  const ofEdge = (state: keyof StateStyles["edge"]) =>
    usable<Pick<EdgeStyle, "color" | "width">>(
      ["color", "width"],
      [read(edge, state, report)],
      report,
    );
  return inStates(ofNode, ofEdge);
}

// Over the default ones of a ground, with its side of each pair
function statesFor(
  { node, edge }: ReturnType<typeof givenStates>,
  ground: Ground,
): StateStyles {
  const own = STATES[ground];
  const ofNode = (state: keyof StateStyles["node"]) => ({
    ...own.node[state],
    ...sideOf(node[state], ground),
  });
  const ofEdge = (state: keyof StateStyles["edge"]) => ({
    ...own.edge[state],
    ...sideOf(edge[state], ground),
  });
  return inStates(ofNode, ofEdge);
}

/** The styles of a graph's nodes and edges, each in the order of the data */
export interface Styles {
  readonly nodes: readonly NodeStyle[];
  readonly edges: readonly (EdgeStyle & Marked)[];
  /** What of the edges' styles is the application's own */
  readonly given: readonly Partial<EdgeStyle>[];
  /** And of an edge without a type or a style of its own */
  readonly plain?: Partial<EdgeStyle>;
  /** The radius of a node without a style by its type or of its own */
  readonly size: number;
  readonly states: StateStyles;
  /** The same on a dark ground */
  readonly onDark: StateStyles;
  /** The words for the types of the edges */
  readonly edgeLabels?: Readonly<Record<string, string>> | undefined;
  readonly issues: readonly DataIssue[];
  /** The boxes measured, for the drawing */
  readonly sized?: Sized | undefined;
}

const unheard: Report = () => undefined;

/** How nodes and edges look that have no type, and nothing but these said of them */
export const looksOf = (graphStyle: GraphStyle | undefined) => ({
  node: (look: Partial<NodeStyle>): NodeStyle =>
    merge(NODE, [[read(graphStyle, "node", unheard)], [look]], unheard),
  edge: (look: Partial<EdgeStyle>): EdgeStyle =>
    merge(EDGE, [[read(graphStyle, "edge", unheard)], [look]], unheard),
});

// The rules by column of the look, checked once
function ruledBy(
  { graphStyle, typesOnly }: StyleRules,
  all: GraphData,
  report: Report,
): { node: Ruled<NodeStyle>; edge: Ruled<EdgeStyle> } {
  if (typesOnly) return { node: ruledByNone, edge: ruledByNone };
  const ofNodes = read(graphStyle, "nodeRules", report);
  const ofEdges = read(graphStyle, "edgeRules", report);
  const tell = (field: string, value: unknown) => {
    report(field, value, undefined);
  };
  return {
    node: rulesIn("nodeRules", ofNodes, fieldsOf(NODE), all.nodes, tell),
    edge: rulesIn("edgeRules", ofEdges, fieldsOf(EDGE), all.edges, tell),
  };
}

/** The style of any node, also of a hidden one, whose faults nobody is told of */
export function nodeStyler(rules: StyleRules): (node: GraphNode) => NodeStyle {
  let ruled: Ruled<NodeStyle> | undefined;
  return (node) => {
    const all = rules.all ?? { nodes: [], edges: [] };
    ruled ??= ruledBy(rules, all, unheard).node;
    return resolveNodeStyle(node, rules, unheard, () => {}, ruled);
  };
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
  const states = givenStates(read(rules.graphStyle, "states", report), report);
  const ruled = ruledBy(rules, rules.all ?? { nodes, edges }, report);
  const plain = read(rules.graphStyle, "edge", unheard);
  const owns = edges.map((edge) =>
    givenEdgeStyle(edge, rules, report, failed, ruled.edge),
  );
  return {
    nodes: nodes.map((node) =>
      resolveNodeStyle(node, rules, report, failed, ruled.node),
    ),
    edges: owns.map((own, index) => ({
      ...EDGE,
      ...own,
      ...markOf(edges[index], rules, report),
    })),
    given: owns,
    plain: given<EdgeStyle>(fieldsOf(EDGE), [[plain]], unheard),
    // What cannot be used in it is told for each node already
    size: merge(NODE, [[read(rules.graphStyle, "node", unheard)]], unheard)
      .size,
    states: statesFor(states, "light"),
    onDark: statesFor(states, "dark"),
    edgeLabels: typeLabelsOf(rules.typeLabels).edge,
    issues,
  };
}
