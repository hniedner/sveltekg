// The rules by column of an application's look: which style the value of a column gives a node or an edge.
import { isShort, keyOf, listOf, quiet } from "./data.js";
import { written } from "./label-text.js";
import { own } from "./own.js";
import {
  isDomain,
  numberIn,
  SCALES,
  shareOf,
  type Ends,
} from "./rule-scales.js";
import {
  isNamed,
  isObject,
  kept,
  keptOr,
  read,
  usable,
  type Fields,
} from "./style-fields.js";
import type { SomeOf } from "./types.ts";

type Names<Style> = readonly (keyof Style & string)[];

type Tell = (place: string, value: unknown) => void;

/** What the rules together say of a node or an edge */
export type Ruled<Style> = (of: object) => Partial<Style> | undefined;
// Adds what one says of a column's value to what is found already, which goes before it
type Adds<Style> = (value: Value, found: Partial<Style>) => void;
/** What a rule says to a reader: a value with its look, or both ends of a scale with theirs */
export interface Said<Style> {
  readonly of: string | Ends<number>;
  readonly looks: readonly Partial<Style>[];
}
interface Kind<Style> {
  readonly add: Adds<Style>;
  readonly said: () => Said<Style>[];
}
interface Rule<Style> extends Kind<Style> {
  /** The application's own */
  readonly given: object;
  readonly by: string;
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
export function valueOf(given: Fields, column: string): Value | undefined {
  const first = quiet(() => given[column]);
  if (isValue(first)) return first;
  const second = quiet(() => dataOf(given)?.[column]);
  return isValue(second) ? second : undefined;
}

// Its own, or of its class: what every object has is no column
const hasField = (fields: Fields, name: string): boolean =>
  Object.hasOwn(fields, name) ||
  (name in fields && !(name in Object.prototype));
export const hasColumn = (given: Fields, column: string): boolean =>
  quiet(
    () => hasField(given, column) || hasField(dataOf(given) ?? {}, column),
  ) ?? false;

// Each value's style by its text: 1 and "1" are one here, as they are as names in an object
function byValue<Style extends object>(
  names: Names<Style>,
  values: Fields,
  report: Tell,
): Kind<Style> {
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
  const all = Object.keys(values)
    .filter(isShort)
    .map((name) => ({ of: name, looks: [styleOf(name)] }));
  const styles = new Map(all.map(({ of, looks }) => [keyOf(of), looks[0]]));
  return {
    add(value, found) {
      const style = styles.get(keyOf(String(value)));
      for (const name in style) found[name] ??= style[name];
    },
    said: () => all,
  };
}

const isGiven = (value: unknown) => value !== undefined;

type Along = (share: number) => unknown;

function alongOf(name: string, given: unknown): Along | undefined {
  const ends = listOf(given as Iterable<unknown>);
  if (!Object.hasOwn(SCALES, name) || ends?.length !== 2) return undefined;
  const both = ends.map((end) => kept(name, end));
  return both.every(isGiven) ? SCALES[name](both as never) : undefined;
}

function byScale<Style extends object>(
  names: Names<Style>,
  { domain, range }: Fields,
  report: Tell,
): Kind<Style> {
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
    const along = keptOr(
      given,
      (it) => alongOf(name, it),
      (it) => {
        report(`range.${name}`, it);
      },
    );
    return along ? [{ name, along }] : [];
  });
  const add: Adds<Style> = (value, found) => {
    const at = numberIn(value);
    if (at === undefined) return;
    const share = shareOf(at, ends);
    for (const { name, along } of scales)
      found[name] ??= along(share) as Style[typeof name];
  };
  const lookAt = (end: number) => {
    const look: Partial<Style> = {};
    add(end, look);
    return look;
  };
  return {
    add,
    // Without a field that can be used both ends look the same
    said: () =>
      scales.length > 0 ? [{ of: ends, looks: ends.map(lookAt) }] : [],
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

function kindOf<Style extends object>(
  names: Names<Style>,
  parts: Fields,
  report: Tell,
): Kind<Style> {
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
  return { given: rule, by, ...kindOf(names, parts, report) };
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

/** What makes a rule of plain data one that cannot be used, if anything: which part of it, if one, and what stands there */
export function faultIn(
  rule: unknown,
  names: readonly string[],
): { readonly part: string; readonly value: unknown } | undefined {
  try {
    ruleOf(rule, names as Names<object>, [], () => undefined);
    return undefined;
  } catch (error) {
    return error as Fault;
  }
}

/** Whether a scale can have these ends for a field */
export const scaleTakes = (name: string, ends: unknown): boolean =>
  quiet(() => alongOf(name, ends)) !== undefined;

/** What each rule of a list that can be used says to a reader, under its column */
export const rulesSaid = <Style extends object>(
  given: unknown,
  names: Names<Style>,
): { rule: object; by: string; said: Said<Style>[] }[] =>
  rulesOf("", given, names, [], () => undefined).map(
    ({ given: rule, by, said }) => ({ rule, by, said: said() }),
  );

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
  if (checked.length === 0) return () => undefined;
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
