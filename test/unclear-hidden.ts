// Values of `hidden` of which it cannot be known what is to be hidden

export interface Unclear {
  readonly hidden: unknown;
  /** What the application's own code threw, where it did */
  readonly thrown?: Error;
}

// Its fields are accessors of its class, as those in Svelte's state: whether one is misnamed is not seen on the object
class Chosen {
  get node() {
    return [];
  }
  get edges() {
    return ["part_of"];
  }
}

const given = (hidden: unknown) => () => ({ hidden });

// Built for each test: an error of its own each time
const throwing = (make: (fail: () => never) => unknown) => (): Unclear => {
  const thrown = new TypeError("no rights yet");
  const hidden = make(() => {
    throw thrown;
  });
  return { hidden, thrown };
};

export const UNCLEAR: [string, () => Unclear][] = [
  ["a text", given("organ")],
  ["an empty text", given("")],
  ["a number", given(1)],
  ["a boolean, true", given(true)],
  ["a boolean, false", given(false)],
  ["a list", given(["organ"])],
  ["a Set", given(new Set(["organ"]))],
  ["a Map", given(new Map([["node", ["organ"]]]))],
  ["a function", given(() => ({ node: ["organ"] }))],
  ["node, a text", given({ node: "organ" })],
  ["node, a number", given({ node: 1 })],
  ["node, true", given({ node: true })],
  ["node, an object", given({ node: { organ: true } })],
  ["edge, a text", given({ edge: "part_of" })],
  ["edge, an object", given({ edge: {} })],
  ["node, a Map", given({ node: new Map([["organ", true]]) })],
  [
    "node, a list that can be gone through once",
    given({ node: new Set(["organ"]).values() }),
  ],
  ["node, a text as an object", given({ node: Object("organ") as unknown })],
  ["an entry of the legend in node", given({ node: [{ type: "organ" }] })],
  ["a promise", given(Promise.resolve({ node: ["organ"] }))],
  ["a promise in node", given({ node: [Promise.resolve("organ")] })],
  ["an object of a class", given(new Chosen())],
  [
    "a key edges that is not listed",
    given(Object.defineProperty({ node: [] }, "edges", { value: [] })),
  ],
  ["a key nodes", given({ nodes: ["organ"] })],
  ["a key edges, of nothing", given({ edges: undefined })],
  ["a key beside node", given({ node: ["organ"], types: [] })],
  ["a key constructor", given({ constructor: ["organ"] })],
  ["a function in node", given({ node: ["organ", () => "organ"] })],
  ["a symbol in edge", given({ edge: [Symbol("part_of")] })],
  ["an object without a text", given({ node: [Object.create(null)] })],
  [
    "an entry whose text throws",
    given({
      node: [
        {
          toString() {
            throw new Error("no text");
          },
        },
      ],
    }),
  ],
  [
    "a field node that throws",
    throwing((fail) => Object.defineProperty({}, "node", { get: fail })),
  ],
  [
    "a field edge that throws",
    throwing((fail) =>
      Object.defineProperty({ node: [] }, "edge", { get: fail }),
    ),
  ],
  [
    "a list that throws",
    throwing((fail) => ({
      node: Object.defineProperty(["organ"], 0, { get: fail }),
    })),
  ],
];
