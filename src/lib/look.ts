// A look of a graph as text, to be stored, and read again with all that GraphView would check. What is unclear in what is to be
// hidden is refused: a look without it would show more than was saved.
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

const names = (reads: Reads) => entries(() => noNull(reads));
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

const ruleOf =
  (all: readonly string[]): Reads =>
  (value, at, tell) => {
    const fault = faultIn(value, all);
    if (fault)
      return void tell(fault.part ? under(at, fault.part) : at, fault.value);
    const read = fields({
      by: only(isText),
      label: only(isText),
      // One without a style is a value of the column all the same
      values: entries(
        () => (style, place, told) => styleOf(all)(style ?? {}, place, told),
      ),
      domain: only(Array.isArray),
      range: each(all, (name) => only((ends) => scaleTakes(name, ends))),
    })(value, at, tell) as Fields;
    // Of a scale nothing may be left, which is told by then
    return faultIn(read, all) ? undefined : read;
  };

const isType = (value: unknown) =>
  !isObject(value) || (Array.isArray(value) && textIn(value) !== undefined);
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
    nodeTypes: names(styleOf(NODE_FIELDS)),
    nodeRules: listed(ruleOf(NODE_FIELDS)),
    edge: styleOf(EDGE_FIELDS),
    edgeTypes: names(styleOf(EDGE_FIELDS)),
    edgeRules: listed(ruleOf(EDGE_FIELDS)),
    states: fields({
      node: each(["hovered", "selected", "muted"], () => styleOf(NODE_FIELDS)),
      edge: each(["hovered", "muted"], () => styleOf(["color", "width"])),
    }),
  }),
  // Checked before all else, and refused where it is unclear
  hidden: fields({ node: only(isObject), edge: only(isObject) }),
  typeLabels: each(["node", "edge"], () => names(only(isWord))),
  gestures: isOneOf("drawing", "shared"),
  controls: only(isBoolean),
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

function checkRules(graphStyle: unknown): void {
  for (const list of ["nodeRules", "edgeRules"]) {
    const rules = isNamed(graphStyle) ? graphStyle[list] : undefined;
    if (Array.isArray(rules) && rules.length > MOST_RULES)
      refuse(`${list} has more than ${MOST_RULES} rules`);
  }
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
 * rules in a list, and more than 262,144 letters
 */
export function readLook(text: string): {
  /** What could be used, for `GraphView` */
  look: GraphLook;
  /** What could not */
  issues: LookIssue[];
} {
  const given = fieldsIn(text);
  checkRules(given.graphStyle);
  checkHidden(given.hidden);
  const issues: LookIssue[] = [];
  const look = readFields(given, "", (field, value) =>
    issues.push({ field, value }),
  ) as GraphLook;
  return { look, issues };
}

// Of another window too
const isPlain = (value: object) => {
  const made = Object.getPrototypeOf(value) as object | null;
  return made === null || Object.getPrototypeOf(made) === null;
};

const isSame = (given: unknown, read: unknown) =>
  given === read || (isMissing(given) && isMissing(read));
// What was read has only lists, plain objects and simple values
const isAlike = (given: unknown, read: unknown): boolean =>
  isObject(given) &&
  isObject(read) &&
  (Array.isArray(given) ? Array.isArray(read) : isPlain(given));

const ownIn = (read: Fields, name: string) =>
  Object.hasOwn(read, name) ? read[name] : undefined;

// Where what is given is not what was read; undefined for nowhere
function lostIn(given: unknown, read: unknown, at: string): string | undefined {
  if (isSame(given, read)) return undefined;
  if (!isAlike(given, read)) return at;
  const [from, to] = [given as Fields, read as Fields];
  for (const name of Object.keys(from)) {
    const lost = lostIn(from[name], ownIn(to, name), under(at, name));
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
