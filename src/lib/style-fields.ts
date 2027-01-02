// The fields of a style: what each can take, and how they are read from what an application gives.
import { isShort } from "./data.js";
import { written } from "./label-text.js";
import type {
  EdgeStyle,
  GraphColor,
  GraphEdge,
  GraphNode,
  LineKind,
  LinePath,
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
export const EDGE: EdgeStyle = {
  color: "#6b7280",
  width: 2,
  // As the layout has it
  path: undefined,
  curved: false,
  line: "solid",
};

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

const LINES: ReadonlySet<unknown> = new Set<LineKind>([
  "solid",
  "dashed",
  "dotted",
]);
const PATHS: ReadonlySet<unknown> = new Set<LinePath>([
  "straight",
  "curved",
  "horizontal",
  "vertical",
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
// Whether a field can take a value, but for a pair of colours
const USABLE: Readonly<Record<string, (value: unknown) => boolean>> = {
  shape: (value) => isShort(value) && SHAPES.has(value),
  color: isColor,
  size: (value) => isSize(value) && value !== 0,
  borderColor: isColor,
  borderWidth: isSize,
  width: isUpTo(WIDEST),
  path: (value) => isShort(value) && PATHS.has(value),
  curved: (value) => typeof value === "boolean",
  line: (value) => isShort(value) && LINES.has(value),
  // Of a kind of edge alone, and so in no style with all its fields
  mark: (value) => value === "struck",
};

export type Fields = Readonly<Record<string, unknown>>;
export const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null;
/** A list has numbers for names, which nobody has meant */
export const isNamed = (value: unknown): value is Fields =>
  isObject(value) && !Array.isArray(value);

const COLOURS: ReadonlySet<string> = new Set(["color", "borderColor"]);

// Each side is read once. Undefined where one of them is no colour
function pairOf(value: unknown): GraphColor | undefined {
  if (!isNamed(value)) return undefined;
  const { light, dark } = value;
  return isColor(light) && isColor(dark)
    ? { light: light as string, dark: dark as string }
    : undefined;
}

/** A field's value as it is kept: undefined where the field cannot take it. A pair may throw, for its sides are read */
export const kept = (field: string, value: unknown): unknown =>
  USABLE[field](value) ? value : COLOURS.has(field) ? pairOf(value) : undefined;

/** The same, and what cannot be used is told: the value, or what it threw */
export function keptOr<Kept>(
  value: unknown,
  keep: (value: unknown) => Kept | undefined,
  tell: (value: unknown) => void,
): Kept | undefined {
  let told = value;
  try {
    const found = keep(value);
    if (found !== undefined) return found;
  } catch (error) {
    told = error;
  }
  tell(told);
  return undefined;
}

/**
 * A style's layers from the lowest to the highest, each with the node or edge whose callback gave it, or with what tells
 * of its faults in place of the usual, as with the type whose style it is
 */
export type Layers<Style> = readonly (readonly [
  SomeOf<Style> | undefined,
  (GraphNode | GraphEdge | undefined)?,
  Report?,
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
  [layer, of, ownReport]: Layers<Style>[number],
  usualReport: Report,
): Partial<Style> {
  const report = ownReport ?? usualReport;
  const found: Partial<Style> = {};
  for (const field of fields) {
    const value: unknown = read(layer, field, report);
    if (value === undefined) continue;
    const use = keptOr(
      value,
      (it) => kept(field, it),
      (it) => {
        report(field, it, of);
      },
    );
    if (use !== undefined) found[field] = use as Style[typeof field];
  }
  return found;
}

export const fieldsOf = <Style extends object>(style: Style) =>
  Object.keys(style) as (keyof Style & string)[];
