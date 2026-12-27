// The fields of a style: what each can take, and how they are read from what an application gives.
import { isShort } from "./data.js";
import { written } from "./label-text.js";
import type {
  EdgeStyle,
  GraphEdge,
  GraphNode,
  NodeShape,
  NodeStyle,
  SomeOf,
} from "./types.ts";

/** A field's value that cannot be used, and the node or edge whose callback answered it */
export type Report = (
  field: string,
  value: unknown,
  of: GraphNode | GraphEdge | undefined,
) => void;

export const NODE: NodeStyle = {
  shape: "circle",
  color: "#2563eb",
  size: 10,
  borderColor: "#1e3a8a",
  borderWidth: 0,
};
export const EDGE: EdgeStyle = { color: "#6b7280", width: 2, curved: false };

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
/**
 * More covers most of a drawing, and names, which stand clear of all that, take long to be placed; less is not seen. What is reckoned from them, as by dividing one by the other, stays a
 * number that way
 */
export const THINNEST = 0.01;
const [LARGEST, WIDEST] = [200, 50];
const isUpTo = (most: number) => (value: unknown) =>
  value === 0 ||
  (typeof value === "number" && value >= THINNEST && value <= most);
const isSize = isUpTo(LARGEST);
/** Whether a field can take a value */
export const USABLE: Readonly<Record<string, (value: unknown) => boolean>> = {
  shape: (value) => isShort(value) && SHAPES.has(value),
  color: isColor,
  size: (value) => isSize(value) && value !== 0,
  borderColor: isColor,
  borderWidth: isSize,
  width: isUpTo(WIDEST),
  curved: (value) => typeof value === "boolean",
};

/** A style's layers from the lowest to the highest, each with the node or edge whose callback gave it */
export type Layers<Style> = readonly (readonly [
  SomeOf<Style> | undefined,
  (GraphNode | GraphEdge)?,
])[];

/**
 * By name, not from a copy: the reactive fields of a class are accessors, which a spread leaves out. One that throws gives
 * nothing, and is told with its error in place of a value
 */
export function read<Of extends object, Field extends keyof Of & string>(
  of: Of | null | undefined,
  field: Field,
  report: Report,
): Of[Field] | undefined {
  try {
    return of?.[field];
  } catch (error) {
    report(written(field), error, undefined);
    return undefined;
  }
}

/** The fields of a layer that can be used; the others are reported */
export function usable<Style extends object>(
  fields: readonly (keyof Style & string)[],
  [layer, of]: Layers<Style>[number],
  report: Report,
): Partial<Style> {
  const found: Partial<Style> = {};
  for (const field of fields) {
    const value: unknown = read(layer, field, report);
    if (value === undefined) continue;
    if (USABLE[field](value)) found[field] = value as Style[typeof field];
    else report(field, value, of);
  }
  return found;
}

export const fieldsOf = <Style extends object>(style: Style) =>
  Object.keys(style) as (keyof Style & string)[];
