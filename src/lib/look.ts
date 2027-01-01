// A look of a graph as text, to be stored, and read again with all that GraphView would check. What is unclear in what is to be
// hidden is refused: a look without it would show more than was saved.
import { boxFields } from "./box/check.js";
import { isShort, textIn } from "./data.js";
import { labelWayOf } from "./label-way.js";
import { written } from "./label-text.js";
import { faultIn, scaleTakes } from "./rules.js";
import {
  EDGE,
  fieldsOf,
  isNamed,
  isObject,
  kept,
  NODE,
  type Fields,
} from "./style-fields.js";
import type { GraphLayout, GraphLook, LookIssue } from "./types.ts";
import { hiddenTypes } from "./visible.js";

const VERSION = 1;
// In UTF-16 units, as a text has its length
const LONGEST = 262_144;
const MOST_RULES = 50;
// By their names, in all: the legend has an entry for each
const MOST_STYLES = 1_000;
const MOST_ISSUES = 100;

type Tell = (field: string, value: unknown) => void;
// What of a value is kept, undefined for nothing. It tells what is left out
type Reads = (value: unknown, at: string, tell: Tell) => unknown;

const under = (at: string, name: string) =>
  at ? `${at}.${written(name)}` : written(name);

const isMissing = (value: unknown) => value === undefined || value === null;

const only =
  (takes: (value: unknown) => boolean): Reads =>
  (value, at, tell) => {
    if (takes(value)) return value;
    tell(at, value);
    return undefined;
  };

// An object of which `readsOf` knows each entry. Made of entries, of which each is its own, also one called __proto__
const entries =
  (readsOf: (name: string) => Reads | undefined): Reads =>
  (value, at, tell) => {
    if (!isNamed(value)) return void tell(at, value);
    const read = Object.entries(value).flatMap(([name, given]) => {
      const reads = readsOf(name) ?? only(() => false);
      const found = reads(given, under(at, name), tell);
      return found === undefined ? [] : [[name, found] as const];
    });
    return Object.fromEntries(read);
  };

const noNull =
  (reads: Reads): Reads =>
  (value, ...more) =>
    isMissing(value) ? undefined : reads(value, ...more);

// What a store has as null is not there
const fields = (all: Readonly<Record<string, Reads>>) =>
  entries((name) => (Object.hasOwn(all, name) ? noNull(all[name]) : undefined));
const each = (all: readonly string[], readsOf: (name: string) => Reads) =>
  fields(Object.fromEntries(all.map((name) => [name, readsOf(name)])));

const listed =
  (reads: Reads): Reads =>
  (value, at, tell) =>
    Array.isArray(value)
      ? value.flatMap((one, index) => {
          const found = reads(one, `${at}[${index}]`, tell);
          return found === undefined ? [] : [found];
        })
      : void tell(at, value);

const isBoolean = (value: unknown) => typeof value === "boolean";
const isText = (value: unknown) => typeof value === "string";
const isOneOf = (...all: readonly unknown[]) =>
  only((value) => isShort(value) && all.includes(value));

// A colour may be a pair, which has no more than its two sides
const field =
  (name: string): Reads =>
  (value, at, tell) => {
    const found = kept(name, value);
    if (found === undefined) return void tell(at, value);
    return isObject(value)
      ? fields({ light: only(isText), dark: only(isText) })(value, at, tell)
      : found;
  };

const NODE_FIELDS = fieldsOf(NODE);
const EDGE_FIELDS = fieldsOf(EDGE);
const styleOf = (all: readonly string[]) => each(all, field);
// One without a style is a type, or a value of the column, all the same
const stylesOf = (
  all: readonly string[],
  more: Readonly<Record<string, Reads>> = {},
) => {
  const one = fields({
    ...Object.fromEntries(all.map((name) => [name, field(name)])),
    ...more,
  });
  return entries(
    () =>
      (style, ...rest) =>
        one(style ?? {}, ...rest),
  );
};

// As the drawing checks it; its colour may be a pair
const boxField = ([name, keep]: [string, (value: unknown) => unknown]) =>
  [
    name,
    name === "textColor" ? field("color") : only((value) => !!keep(value)),
  ] as const;
const box = fields(
  Object.fromEntries(Object.entries(boxFields({ kept })).map(boxField)),
);

// Its ends one by one, for a pair may have more than its two sides
const rangeOf =
  (name: string): Reads =>
  (ends, at, tell) =>
    scaleTakes(name, ends)
      ? listed(field(name))(ends, at, tell)
      : void tell(at, ends);

const ruleOf = (all: readonly string[]): Reads => {
  const parts = fields({
    by: only(isText),
    label: only(isText),
    values: stylesOf(all),
    domain: only(Array.isArray),
    range: each(all, rangeOf),
  });
  return (value, at, tell) => {
    let isTold = false;
    const told: Tell = (...what) => {
      isTold = true;
      tell(...what);
    };
    const isUsable = (rule: unknown) => {
      const fault = faultIn(rule, all);
      if (fault && !isTold)
        told(fault.part ? under(at, fault.part) : at, fault.value);
      return !fault;
    };
    if (!isUsable(value)) return undefined;
    const cleaned = parts(value, at, told);
    // Of a scale nothing may be left
    return isUsable(cleaned) ? cleaned : undefined;
  };
};

const isType = (value: unknown) =>
  Array.isArray(value)
    ? textIn(value) !== undefined
    : !isObject(value) && Math.abs(value as number) !== Infinity;
const typesIn: Reads = (value, ...more) =>
  isText(value) && value !== "" ? value : listed(only(isType))(value, ...more);

const isWord = (value: unknown) => isText(value) || typeof value === "number";

const LAYOUTS: Readonly<Record<GraphLayout, true>> = {
  auto: true,
  force: true,
  hierarchy: true,
  radial: true,
  concentric: true,
  grid: true,
};

const LOOK: Readonly<Record<keyof GraphLook, Reads>> = {
  layout: isOneOf(...Object.keys(LAYOUTS)),
  layoutOptions: fields({
    hierarchyTypes: typesIn,
    direction: isOneOf("auto", "BT", "TB", "LR", "RL"),
  }),
  labels: only((value) => labelWayOf(value) === value),
  graphStyle: fields({
    node: styleOf(NODE_FIELDS),
    // A box belongs to a type alone
    nodeTypes: stylesOf(NODE_FIELDS, { box }),
    nodeRules: listed(ruleOf(NODE_FIELDS)),
    edge: styleOf(EDGE_FIELDS),
    // A mark belongs to a kind alone
    edgeTypes: stylesOf(EDGE_FIELDS, { mark: field("mark") }),
    edgeRules: listed(ruleOf(EDGE_FIELDS)),
    states: fields({
      node: each(["hovered", "selected", "muted"], () => styleOf(NODE_FIELDS)),
      edge: each(["hovered", "selected", "muted"], () =>
        styleOf(["color", "width"]),
      ),
    }),
  }),
  // Checked before all else, and refused where it is unclear
  hidden: fields({ node: only(isObject), edge: only(isObject) }),
  typeLabels: each(["node", "edge"], () => entries(() => noNull(only(isWord)))),
  gestures: isOneOf("drawing", "shared"),
  controls: isOneOf(true, false, "below"),
  draggable: only(isBoolean),
};
const readFields = fields(LOOK);

const refuse = (why: string): never => {
  throw new TypeError(`This look cannot be used: ${why}`);
};

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return refuse("it is no JSON");
  }
}

function checkHidden(hidden: unknown): void {
  const { failed } = hiddenTypes(() => hidden)();
  if (failed) throw failed.error;
}

const sizeOf = (styles: unknown) =>
  isNamed(styles) ? Object.keys(styles).length : 0;

// How many styles the rules of a list have by value
function valuesIn(list: string, rules: unknown): number {
  if (!Array.isArray(rules)) return 0;
  if (rules.length > MOST_RULES)
    refuse(`${list} has more than ${MOST_RULES} rules`);
  return rules.reduce<number>(
    (sum, rule) => sum + (isNamed(rule) ? sizeOf(rule.values) : 0),
    0,
  );
}

function checkSizes(graphStyle: unknown): void {
  if (!isNamed(graphStyle)) return;
  const { nodeTypes, edgeTypes, nodeRules, edgeRules } = graphStyle;
  const count =
    sizeOf(nodeTypes) +
    sizeOf(edgeTypes) +
    valuesIn("nodeRules", nodeRules) +
    valuesIn("edgeRules", edgeRules);
  if (count > MOST_STYLES)
    refuse(`it has more than ${MOST_STYLES} styles by type or value`);
}

function fieldsIn(text: unknown): Fields {
  if (typeof text !== "string") return refuse("it is no text");
  if (text.length > LONGEST)
    refuse(`its text is longer than ${LONGEST} letters`);
  const given = parsed(text);
  if (!isNamed(given)) return refuse("it is no object");
  const { version, ...rest } = given;
  if (version !== VERSION)
    refuse(`its version is not ${VERSION}, the one that is known here`);
  return rest;
}

/**
 * Reads the text of a look, from `writeLook` or from anywhere: pass it on to `GraphView` as `{...look}`. What cannot be used is
 * left out and stands in `issues`, also a field of a wrong name, which would do nothing. It throws where the rest would show
 * more than was saved, or mean something else: at another version, a `hidden` that is unclear, what is no look, more than 50
 * rules in a list, 1,000 styles by type or value, 100 issues or 262,144 letters
 */
export function readLook(text: string): {
  /** What could be used, for `GraphView` */
  look: GraphLook;
  /** What could not */
  issues: LookIssue[];
} {
  const given = fieldsIn(text);
  checkSizes(given.graphStyle);
  checkHidden(given.hidden);
  const issues: LookIssue[] = [];
  const look = readFields(given, "", (field, value) => {
    if (issues.length === MOST_ISSUES)
      refuse(`it has more than ${MOST_ISSUES} faults`);
    issues.push({ field, value });
  }) as GraphLook;
  return { look, issues };
}

// Of another window too
const isPlain = (value: object) => {
  const made = Object.getPrototypeOf(value) as object | null;
  return made === null || Object.getPrototypeOf(made) === null;
};

const isEmpty = (read: unknown) =>
  read === undefined || (isNamed(read) && Object.keys(read).length === 0);
const isSame = (given: unknown, read: unknown) =>
  given === read || (isMissing(given) && isEmpty(read));
// What was read has only lists, plain objects and simple values
const isAlike = (given: unknown, read: unknown): boolean =>
  isObject(given) &&
  isObject(read) &&
  (Array.isArray(given) ? Array.isArray(read) : isPlain(given));

const ownIn = (read: Fields, name: string) =>
  Object.hasOwn(read, name) ? read[name] : undefined;

// Also what is not listed, or is missing in a list: the package reads by name
const partsOf = (given: object, at: string) =>
  Array.isArray(given)
    ? [...given.keys()].map((index) => [String(index), `${at}[${index}]`])
    : Reflect.ownKeys(given).map((name) => [
        String(name),
        under(at, String(name)),
      ]);

// Where what is given is not what was read; undefined for nowhere
function lostIn(given: unknown, read: unknown, at: string): string | undefined {
  if (isSame(given, read)) return undefined;
  if (!isAlike(given, read)) return at;
  for (const [name, place] of partsOf(given as object, at)) {
    const [from, to] = [(given as Fields)[name], ownIn(read as Fields, name)];
    const lost = lostIn(from, to, place);
    if (lost !== undefined) return lost;
  }
  return undefined;
}

const unwritten = (field: string): never => {
  throw new TypeError(
    `This look cannot be written: ${field.slice(0, 200) || "it"} would be lost`,
  );
};

/**
 * A look as text, for `readLook`. It throws where something of it would not come back the same: a layout function, the ids in
 * `center`, a `Set`, a field that no look has. What is `undefined` is not written
 */
export function writeLook(look: GraphLook): string {
  if (!isNamed(look)) return unwritten("");
  checkHidden(look.hidden);
  const version = { version: VERSION };
  const text = JSON.stringify(Object.assign({}, version, look, version));
  const { look: read, issues } = readLook(text);
  for (const { field } of issues) unwritten(field);
  const lost = lostIn(look, read, "");
  return lost === undefined ? text : unwritten(lost);
}
