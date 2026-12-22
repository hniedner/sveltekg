// What an application without types, or with a translation that is missing, may pass as its words.
const NO_TEXT: [string, unknown][] = [
  ["undefined", undefined],
  ["null", null],
  ["empty", ""],
  ["blank", " \n"],
  ["a number", 5],
];

/** Messages of which none can be used, by the names and types of a component's own: with each, its own words stay */
export function unusable<Words extends object>(
  own: Words,
): [string, Partial<Words>][] {
  const words = Object.entries(own);
  const functions = words.filter(([, word]) => typeof word === "function");
  const each = (of: [string, unknown][], value: (word: unknown) => unknown) =>
    Object.fromEntries(
      of.map(([key, word]) => [key, value(word)]),
    ) as Partial<Words>;
  return [
    ...NO_TEXT.map(([name, value]): [string, Partial<Words>] => [
      `words that are ${name}`,
      each(words, () => value),
    ]),
    [
      "functions for texts and texts for functions",
      each(words, (word) =>
        typeof word === "function" ? "A text" : () => "A text",
      ),
    ],
    ...(functions.length > 0 ? NO_TEXT : []).map(
      ([name, value]): [string, Partial<Words>] => [
        `functions whose answer is ${name}`,
        each(functions, () => () => value),
      ],
    ),
  ];
}
