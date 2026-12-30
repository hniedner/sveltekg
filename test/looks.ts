// What the tests of a look as text share: the two functions as the package gives them, texts of looks, and made-up looks.
import { expect } from "vitest";
import * as library from "../src/lib/index.ts";
import { random } from "./graphs.ts";

/** A look, also one that nobody has checked */
export type Look = Record<string, unknown>;
export interface Issue {
  readonly field: string;
  readonly value: unknown;
}
interface Api {
  readonly writeLook: (look: unknown) => string;
  readonly readLook: (text: unknown) => { look: Look; issues: Issue[] };
}

/**
 * The two functions from the package's index. To be asked for outside of what is expected to throw: that they are not
 * there yet must not pass for a refusal
 */
export function api(): Api {
  const found = library as unknown as Partial<Api>;
  expect(typeof found.writeLook, "writeLook is not there yet").toBe("function");
  expect(typeof found.readLook, "readLook is not there yet").toBe("function");
  return found as Api;
}

/** The text of a look of version 1 with these fields, as it may come from anywhere */
export const textOf = (fields: Look): string =>
  JSON.stringify({ version: 1, ...fields });

/** The same with fields as they are written, for names that an object of this language does not take as they are */
export const textWith = (fields: string): string => `{"version":1,${fields}}`;

/** What `act` throws: an Error, with a message that is short whatever was given */
export function thrownBy(act: () => unknown): Error {
  let thrown: unknown = "nothing was thrown";
  try {
    act();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(Error);
  expect((thrown as Error).message.length).toBeLessThan(300);
  return thrown as Error;
}

/** A look made up from a seed: any of its fields, each with values that it can take */
export function madeUpLook(seed: number): Look {
  const next = random(seed);
  const upTo = (most: number) => Math.floor(next() * (most + 1));
  const oneOf = <Item>(...items: Item[]): Item => items[upTo(items.length - 1)];
  const bool = () => oneOf(true, false);
  // Each of these may be missing
  const some = (fields: Record<string, () => unknown>): Look =>
    Object.fromEntries(
      Object.entries(fields)
        .filter(() => next() < 0.6)
        .map(([name, make]) => [name, make()]),
    );
  const many = <Item>(make: () => Item, most = 3): Item[] =>
    Array.from({ length: upTo(most) }, make);
  const name = () =>
    oneOf("organ", "tissue", "is a", "Zelle", "10", "", "a.b", "true");
  const type = () => oneOf<unknown>(name(), upTo(20) - 5, 2.5, bool(), null);
  const named = (make: () => unknown) => () =>
    Object.fromEntries(many(() => [name(), make()]));

  const hex = () => `#${(0x100000 + upTo(0xefffff)).toString(16)}`;
  const one = () =>
    oneOf(hex(), "#abc", "#12345678", "rgb(1, 2, 3)", "rgba(4,5,6,0.5)");
  const color = () => oneOf<unknown>(one(), { light: one(), dark: one() });
  const size = () => oneOf(0.01, 200, 1 + upTo(30), 2.25);
  const width = () => oneOf(0, 0.01, 50, 1 + upTo(8));
  const node = {
    shape: () => oneOf("circle", "square", "diamond", "triangle", "octagon"),
    color,
    size,
    borderColor: color,
    borderWidth: () => oneOf(0, 0.01, 200, upTo(5)),
  };
  const edge = {
    color,
    width,
    curved: bool,
    line: () => oneOf("solid", "dashed", "dotted"),
  };
  const nodeStyle = () => some(node);
  const edgeStyle = () => some(edge);
  const thin = () => some({ color, width });

  const column = () => oneOf("status", "rank", "type", "of nobody");
  const rule = (style: () => Look, thick: string, of: () => number) => () => {
    const by = {
      ...some({ label: () => oneOf("Status", "") }),
      by: column(),
    };
    if (bool()) return { ...by, values: named(style)() };
    return {
      ...by,
      domain: [0 - upTo(5), upTo(100) + 1],
      range: oneOf<object>(
        { [thick]: [of(), of()] },
        { color: [color(), color()] },
        { [thick]: [of(), of()], color: [color(), color()] },
      ),
    };
  };

  return some({
    layout: () =>
      oneOf("auto", "force", "hierarchy", "radial", "concentric", "grid"),
    layoutOptions: () =>
      some({
        hierarchyTypes: () => many(type),
        direction: () => oneOf("auto", "BT", "TB", "LR", "RL"),
      }),
    labels: () => oneOf("off", "plain", "pills"),
    graphStyle: () =>
      some({
        node: nodeStyle,
        nodeTypes: named(nodeStyle),
        nodeRules: () => many(rule(nodeStyle, "size", size)),
        edge: edgeStyle,
        edgeTypes: named(edgeStyle),
        edgeRules: () => many(rule(edgeStyle, "width", width)),
        states: () =>
          some({
            node: () =>
              some({
                hovered: nodeStyle,
                selected: nodeStyle,
                muted: nodeStyle,
              }),
            edge: () => some({ hovered: thin, muted: thin }),
          }),
      }),
    hidden: () => some({ node: () => many(type), edge: () => many(type) }),
    typeLabels: () => {
      const words = named(() => oneOf("Organ", "", "of the body"));
      return some({ node: words, edge: words });
    },
    gestures: () => oneOf("drawing", "shared"),
    controls: bool,
    draggable: bool,
  });
}
