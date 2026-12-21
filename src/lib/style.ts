import type { GraphData } from "./data.ts";
import type {
  DataIssue,
  EdgeStyle,
  GraphEdge,
  GraphNode,
  GraphStyle,
  NodeStyle,
} from "./types.ts";

export interface StyleRules {
  readonly graphStyle?: GraphStyle;
  readonly nodeStyle?: (node: GraphNode) => Partial<NodeStyle> | undefined;
  readonly edgeStyle?: (edge: GraphEdge) => Partial<EdgeStyle> | undefined;
}

type Subject = GraphNode | GraphEdge | GraphStyle;
type Report = (value: string, of: Subject) => void;

const NODE: NodeStyle = {
  shape: "circle",
  color: "#2563eb",
  size: 10,
  borderColor: "#1e3a8a",
  borderWidth: 0,
};
const EDGE: EdgeStyle = { color: "#6b7280", width: 2, curved: false };
const LABEL = { labelColor: "#1f2937" };

// What the drawing library reads for certain. It takes any other text for black, without a word
const HEX = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const RGB = /^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+\s*)?\)$/i;
const readable = (color: string) => HEX.test(color) || RGB.test(color);

// A style's layers from the lowest to the highest, each with what an unreadable colour in it is reported for
type Layers<Style> = readonly (readonly [
  Partial<Style> | undefined,
  Subject,
])[];

// Field by field, the highest layer that gives a value. A colour the drawing cannot read gives none
function merge<Style extends object>(
  lowest: Style,
  layers: Layers<Style>,
  report: Report,
): Style {
  const merged = { ...lowest };
  const usable = (key: string, value: unknown, of: Subject) => {
    if (value === undefined) return false;
    if (typeof value !== "string" || !/color$/i.test(key)) return true;
    if (readable(value)) return true;
    report(value, of);
    return false;
  };
  for (const [layer = {}, of] of layers)
    for (const key of Object.keys(lowest) as (keyof Style & string)[]) {
      const value = (layer as Partial<Style>)[key];
      if (usable(key, value, of)) merged[key] = value as Style[typeof key];
    }
  return merged;
}

// Only an entry of the application's own: a type may be named as something every object has
const ofType = <Style>(
  styles: Readonly<Record<string, Style>> = {},
  type = "",
): Style | undefined =>
  Object.hasOwn(styles, type) ? styles[type] : undefined;

export function resolveNodeStyle(
  node: GraphNode,
  { graphStyle = {}, nodeStyle }: StyleRules,
  report: Report,
): NodeStyle {
  return merge(
    NODE,
    [
      [graphStyle.node, graphStyle],
      [ofType(graphStyle.nodeTypes, node.type), graphStyle],
      [nodeStyle?.(node), node],
    ],
    report,
  );
}

export function resolveEdgeStyle(
  edge: GraphEdge,
  { graphStyle = {}, edgeStyle }: StyleRules,
  report: Report,
): EdgeStyle {
  return merge(
    EDGE,
    [
      [graphStyle.edge, graphStyle],
      [ofType(graphStyle.edgeTypes, edge.type), graphStyle],
      [edgeStyle?.(edge), edge],
    ],
    report,
  );
}

/** The styles of a graph's nodes and edges, each in the order of the data */
export interface Styles {
  readonly nodes: readonly NodeStyle[];
  readonly edges: readonly EdgeStyle[];
  readonly labelColor: string;
  readonly issues: readonly DataIssue[];
}

export function resolveStyles(
  { nodes, edges }: GraphData,
  rules: StyleRules,
): Styles {
  const issues: DataIssue[] = [];
  const report: Report = (value, of) =>
    issues.push({ kind: "unreadable-color", value, of });
  const { graphStyle = {} } = rules;
  return {
    nodes: nodes.map((node) => resolveNodeStyle(node, rules, report)),
    edges: edges.map((edge) => resolveEdgeStyle(edge, rules, report)),
    ...merge(LABEL, [[graphStyle, graphStyle]], report),
    issues,
  };
}
