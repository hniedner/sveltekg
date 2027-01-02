// Which nodes and edges are selected, and which a spotlight mutes.
import { expect, test } from "vitest";
import { edgeMuted, nodeStates, singlesOf } from "./states.ts";
import { graph } from "../../test/graphs.ts";

// a neighbour of b on each side (a into b, b into c), an edge between those two, and a chain beyond them
const data = graph("a b c d e", "a>b b>c a>c c>d d>e");

const which = (
  states: ReturnType<typeof nodeStates>,
  state: "selected" | "spotlit" | "muted",
) =>
  [...states]
    .filter(([, it]) => it[state])
    .map(([id]) => id)
    .join(" ");

test("every node has a state, none selected or muted when nothing is asked", () => {
  const states = nodeStates(data, {});
  expect([...states.keys()].join(" ")).toBe("a b c d e");
  expect(which(states, "selected")).toBe("");
  expect(which(states, "muted")).toBe("");
  expect(edgeMuted(data)).toEqual([false, false, false, false, false]);
});

test("the selected are those named, and an unknown id is none of them", () => {
  const states = nodeStates(data, { selected: ["d", "a", "nobody"] });
  expect(which(states, "selected")).toBe("a d");
  expect(states.size).toBe(5);
  expect(which(states, "muted")).toBe("");
});

test.each([
  ["b", "d e", [false, false, false, true, true]],
  ["d", "a b", [true, true, true, false, false]],
  ["e", "a b c", [true, true, true, true, false]],
  ["nobody", "", [false, false, false, false, false]],
])(
  "a spotlight on %s keeps it, its neighbours either way and the edges among them",
  (spotlight, muted, edges) => {
    const states = nodeStates(data, { spotlight });
    expect(which(states, "muted")).toBe(muted);
    // It alone is in the spotlight, not the neighbours it keeps
    expect(which(states, "spotlit")).toBe(
      spotlight === "nobody" ? "" : spotlight,
    );
    expect(edgeMuted(data, spotlight)).toEqual(edges);
  },
);

test.each([
  [["d", "c", "a"], "b e", [true, true, false, false, true]],
  [["b"], "a c d e", [true, true, true, true, true]],
  [["b", "nobody"], "a c d e", [true, true, true, true, true]],
  [["nobody"], "", [false, false, false, false, false]],
  [[], "", [false, false, false, false, false]],
])(
  "a spotlight on the list %j keeps these nodes and the edges among them, and no neighbours",
  (spotlight, muted, edges) => {
    const states = nodeStates(data, { spotlight });
    expect(which(states, "muted")).toBe(muted);
    const there = data.nodes.filter(({ id }) => spotlight.includes(id));
    expect(which(states, "spotlit")).toBe(there.map(({ id }) => id).join(" "));
    expect(edgeMuted(data, spotlight)).toEqual(edges);
  },
);

test("told from a crowd are the selected nodes and the one in the spotlight, and no other", () => {
  const told = (marks: Parameters<typeof nodeStates>[1]) =>
    singlesOf(nodeStates(data, marks));
  expect(told({})).toEqual([]);
  expect(told({ selected: ["d", "a"] })).toEqual(["a", "d"]);
  expect(told({ spotlight: "b" })).toEqual(["b"]);
  expect(told({ selected: ["a"], spotlight: "e" })).toEqual(["a", "e"]);
});
