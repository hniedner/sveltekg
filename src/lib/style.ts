import type { GraphData } from "./data.ts";
import type {
  DataIssue,
  EdgeStyle,
  GraphEdge,
  GraphNode,
  GraphStyle,
  NodeShape,
  NodeStyle,
  SomeOf,
} from "./types.ts";

export interface StyleRules {
  readonly graphStyle?: GraphStyle | undefined;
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
const LABEL = { labelColor: "#1f2937" };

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
const isColor = (value: unknown) =>
  typeof value === "string" && COLOR.test(value);
const isWidth = (value: unknown) =>
  Number.isFinite(value) && Number(value) >= 0;
const USABLE: Readonly<Record<string, (value: unknown) => boolean>> = {
  shape: (value) => SHAPES.has(value),
  color: isColor,
  size: (value) => isWidth(value) && value !== 0,
  borderColor: isColor,
  borderWidth: isWidth,
  width: isWidth,
  curved: (value) => typeof value === "boolean",
  labelColor: isColor,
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

// Field by field, the highest layer that gives a usable value
function merge<Style extends object>(
  lowest: Style,
  layers: Layers<Style>,
  report: Report,
): Style {
  const merged = { ...lowest };
  const fields = Object.keys(lowest) as (keyof Style & string)[];
  for (const [layer, of] of layers)
    for (const field of fields) {
      const value = read(layer, field);
      if (value === undefined) continue;
      if (USABLE[field](value)) merged[field] = value;
      else report(field, value, of);
    }
  return merged;
}

// Only an entry of the application's own: a type may be named as something every object has
const ofType = <Style>(
  styles: Readonly<Record<string, Style>> | null | undefined,
  type = "",
): Style | undefined =>
  styles && Object.hasOwn(styles, type) ? styles[type] : undefined;

export function resolveNodeStyle(
  node: GraphNode,
  { graphStyle, nodeStyle }: StyleRules,
  report: Report,
): NodeStyle {
  return merge(
    NODE,
    [
      [graphStyle?.node],
      [ofType(graphStyle?.nodeTypes, node.type)],
      [nodeStyle?.(node), node],
    ],
    report,
  );
}

export function resolveEdgeStyle(
  edge: GraphEdge,
  { graphStyle, edgeStyle }: StyleRules,
  report: Report,
): EdgeStyle {
  return merge(
    EDGE,
    [
      [graphStyle?.edge],
      [ofType(graphStyle?.edgeTypes, edge.type)],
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
  const report: Report = (field, value, of) =>
    issues.push({ kind: "unusable-style", field, value, of });
  return {
    nodes: nodes.map((node) => resolveNodeStyle(node, rules, report)),
    edges: edges.map((edge) => resolveEdgeStyle(edge, rules, report)),
    ...merge(LABEL, [[rules.graphStyle]], report),
    issues,
  };
}
