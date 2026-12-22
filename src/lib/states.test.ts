// Which nodes and edges are selected, and which a spotlight mutes.
import { expect, test } from "vitest";
import { edgeMuted, nodeStates } from "./states.ts";
import { graph } from "../../test/graphs.ts";

// a neighbour of b on each side (a into b, b into c), an edge between those two, and a chain beyond them
const data = graph("a b c d e", "a>b b>c a>c c>d d>e");

const which = (
  states: ReturnType<typeof nodeStates>,
  state: "selected" | "muted",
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
    expect(which(nodeStates(data, { spotlight }), "muted")).toBe(muted);
    expect(edgeMuted(data, spotlight)).toEqual(edges);
  },
);
