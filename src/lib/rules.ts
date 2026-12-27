// The rules by column of an application's look: which style the value of a column gives a node or an edge.
import { isShort, keyOf, listOf, quiet } from "./data.js";
import { written } from "./label-text.js";
import { own } from "./own.js";
import { isDomain, numberIn, SCALES, shareOf } from "./rule-scales.js";
import { read, USABLE, usable } from "./style-fields.js";
import type { SomeOf } from "./types.ts";

type Fields = Readonly<Record<string, unknown>>;
type Names<Style> = readonly (keyof Style & string)[];

type Tell = (place: string, value: unknown) => void;

/** What the rules together say of a node or an edge */
export type Ruled<Style> = (of: object) => Partial<Style>;
// Adds what one says of a column's value to what is found already, which goes before it
type Adds<Style> = (value: Value, found: Partial<Style>) => void;
interface Rule<Style> {
  readonly by: string;
  readonly add: Adds<Style>;
}

type Knows<Style> = readonly [
  names: Names<Style>,
  all: readonly object[],
  report: Tell,
];

// A rule that cannot be used: which part of it, and what stands there
class Fault extends Error {
  readonly part: string;
  readonly value: unknown;
  constructor(part: string, value: unknown) {
    super(part);
    this.part = part;
    this.value = value;
  }
}

const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null;
// A list has numbers for names, which nobody has meant
const isNamed = (value: unknown): value is Fields =>
  isObject(value) && !Array.isArray(value);

type Value = string | number | bigint | boolean;
const KINDS: ReadonlySet<string> = new Set([
  "string",
  "number",
  "bigint",
  "boolean",
]);
const isValue = (value: unknown): value is Value =>
  KINDS.has(typeof value) && !Number.isNaN(value);

const dataOf = ({ data }: Fields): Fields | undefined =>
  isObject(data) ? data : undefined;

// Of the application's own object: its reactive fields are heard, and what throws is no value
function valueOf(given: Fields, column: string): Value | undefined {
  const first = quiet(() => given[column]);
  if (isValue(first)) return first;
  const second = quiet(() => dataOf(given)?.[column]);
  return isValue(second) ? second : undefined;
}

// Its own, or of its class: what every object has is no column
const hasField = (fields: Fields, name: string): boolean =>
  Object.hasOwn(fields, name) ||
  (name in fields && !(name in Object.prototype));
const hasColumn = (given: Fields, column: string): boolean =>
  quiet(
    () => hasField(given, column) || hasField(dataOf(given) ?? {}, column),
  ) ?? false;

// Each value's style by its text: 1 and "1" are one here, as they are as names in an object
function byValue<Style extends object>(
  names: Names<Style>,
  values: Fields,
  report: Tell,
): Adds<Style> {
  const styleOf = (name: string): Partial<Style> => {
    const place = `values.${written(name)}`;
    const style = read(values, name, (_, error) => {
      report(place, error);
    });
    // A colour in place of a style, say
    if (!isNamed(style ?? {})) report(place, style);
    return usable(names, [style as SomeOf<Style>], (field, value) => {
      report(`${place}.${field}`, value);
    });
  };
  const styles = new Map(
    Object.keys(values)
      .filter(isShort)
      .map((name) => [keyOf(name), styleOf(name)]),
  );
  return (value, found) => {
    const style = styles.get(keyOf(String(value)));
    for (const name in style) found[name] ??= style[name];
  };
}

type Along = (share: number) => unknown;

function alongOf(name: string, given: unknown): Along | undefined {
  const ends = listOf(given as Iterable<unknown>);
  const canScale = Object.hasOwn(SCALES, name) && ends?.length === 2;
  return canScale && ends.every(USABLE[name])
    ? SCALES[name](ends as never)
    : undefined;
}

function byScale<Style extends object>(
  names: Names<Style>,
  { domain, range }: Fields,
  report: Tell,
): Adds<Style> {
  const ends = listOf(domain as Iterable<unknown>);
  if (!isDomain(ends)) throw new Fault("domain", domain);
  if (!isNamed(range)) throw new Fault("range", range);
  const said = names.flatMap((name) => {
    const given = read(range, name, (_, error) => {
      report(`range.${name}`, error);
    });
    return given === undefined ? [] : [{ name, given }];
  });
  if (said.length === 0) throw new Fault("range", range);
  const scales = said.flatMap(({ name, given }) => {
    const along = alongOf(name, given);
    if (along) return [{ name, along }];
    report(`range.${name}`, given);
    return [];
  });
  return (value, found) => {
    const at = numberIn(value);
    if (at === undefined) return;
    const share = shareOf(at, ends);
    for (const { name, along } of scales)
      found[name] ??= along(share) as Style[typeof name];
  };
}

const PARTS = ["by", "values", "domain", "range"] as const;

// Each is read once
function partsOf(rule: Fields): Fields {
  const partOf = (part: string) => {
    try {
      return rule[part];
    } catch (error) {
      throw new Fault(part, error);
    }
  };
  return Object.fromEntries(PARTS.map((part) => [part, partOf(part)]));
}

const isGiven = (value: unknown) => value !== undefined;

// By values or on a scale: one with both, or with neither, may mean anything
function checkKind(rule: Fields, { values, domain, range }: Fields): void {
  const isScale = [domain, range].some(isGiven);
  if (isGiven(values) === isScale) throw new Fault("", rule);
}

// A column that no record has is most often misspelt. Before there are any it cannot be known
function columnIn(by: unknown, all: readonly object[]): string {
  const isColumn = typeof by === "string" && by !== "";
  if (!isColumn) throw new Fault("by", by);
  if (all.length > 0 && !all.some((one) => hasColumn(own<Fields>(one), by)))
    throw new Fault("by", by);
  return by;
}

function addsOf<Style extends object>(
  names: Names<Style>,
  parts: Fields,
  report: Tell,
): Adds<Style> {
  if (!isGiven(parts.values)) return byScale(names, parts, report);
  if (!isNamed(parts.values)) throw new Fault("values", parts.values);
  return byValue(names, parts.values, report);
}

function ruleOf<Style extends object>(
  rule: unknown,
  names: Names<Style>,
  all: readonly object[],
  report: Tell,
): Rule<Style> {
  if (!isNamed(rule)) throw new Fault("", rule);
  const parts = partsOf(rule);
  checkKind(rule, parts);
  const by = columnIn(parts.by, all);
  return { by, add: addsOf(names, parts, report) };
}

// How many entries a list has: none where it is no list, which is told, or not there
function countIn(given: unknown, tell: (value: unknown) => void): number {
  try {
    if (Array.isArray(given)) return given.length;
    if (given !== undefined && given !== null) tell(given);
  } catch (error) {
    tell(error);
  }
  return 0;
}

// Those of a list that can be used. Of each other one it is told what is wrong, with its place in the list, from 1 on
function rulesOf<Style extends object>(
  list: string,
  given: unknown,
  ...[names, all, report]: Knows<Style>
): Rule<Style>[] {
  const length = countIn(given, (value) => {
    report(list, value);
  });
  return Array.from({ length }, (_, index) => index).flatMap((index) => {
    const place = `${list} ${index + 1}`;
    const tell: Tell = (part, value) => {
      report(part ? `${place}: ${part}` : place, value);
    };
    try {
      return [ruleOf((given as unknown[])[index], names, all, tell)];
    } catch (error) {
      // Whatever else throws is a field or an entry of the application's
      if (error instanceof Fault) tell(error.part, error.value);
      else tell("", error);
      return [];
    }
  });
}

/**
 * A list of rules as one function, which gives a node or an edge what they say together, field by field the last one that
 * says something. It is checked here, once, and `report` hears of what cannot be used. `all` are the nodes or edges that there
 * are, the hidden ones too
 */
export function rulesIn<Style extends object>(
  list: string,
  given: unknown,
  ...knows: Knows<Style>
): Ruled<Style> {
  const checked = rulesOf(list, given, ...knows);
  // The last goes first, and what it says stays: a colour that another one covers is not even mixed
  checked.reverse();
  const columns = [...new Set(checked.map(({ by }) => by))];
  const order = checked.map(({ by, add }) => ({
    at: columns.indexOf(by),
    add,
  }));
  return (of) => {
    const given = own<Fields>(of);
    const values = columns.map((column) => valueOf(given, column));
    const found: Partial<Style> = {};
    for (const { at, add } of order) {
      const value = values[at];
      if (value !== undefined) add(value, found);
    }
    return found;
  };
}
