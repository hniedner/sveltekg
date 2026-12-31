// What of a look's boxes is told as unusable, and what of them is still used. In a graph: node-boxes.test.ts.
import { expect, test } from "vitest";
import type { GraphNode, GraphStyle } from "../types.ts";
import { checkedBoxes } from "./check.js";
import { CHECKS } from "./tools.js";

const node = (id: string, more: object = {}) =>
  ({ id, label: id, type: "term", ...more }) as GraphNode;

function checked(box: object, nodes: GraphNode[], types: object = {}) {
  const graphStyle = {
    nodeTypes: { term: { box }, ...types },
  } as GraphStyle;
  return checkedBoxes(CHECKS, graphStyle, { nodes, edges: [] });
}

/** An object whose field cannot be read */
const throwing = (name: string): object =>
  Object.defineProperty<object>({}, name, {
    enumerable: true,
    get: () => {
      throw new Error("unreadable");
    },
  });

const told = (field: string): unknown =>
  expect.objectContaining({ kind: "unusable-style", field }) as unknown;

test("a note's column that one node of the type has is used, though another node has none", () => {
  const nodes = [node("a", { code: "C1" }), node("b")];
  const { of, issues } = checked({ noteBy: "code" }, nodes);
  expect(of(nodes[1])).toEqual({ noteBy: "code" });
  expect(issues).toEqual([]);
});

test("a note's column that no node has is told and left out, and the rest of the box is used", () => {
  const nodes = [node("a")];
  const box = { noteBy: "code", maxWidth: 100 };
  const { of, issues } = checked(box, nodes);
  expect(of(nodes[0])).toEqual({ maxWidth: 100, noteBy: undefined });
  expect(issues).toEqual([told("nodeTypes.term.box.noteBy")]);
});

test("a field of a box that cannot be read is told by its name", () => {
  const { issues } = checked(throwing("maxWidth"), [node("a")]);
  expect(issues).toEqual([told("nodeTypes.term.box.maxWidth")]);
});

test("a box of a type that cannot be read is told by the type", () => {
  const nodes = [node("a"), node("b", { type: "other" })];
  const { of, issues } = checked({}, nodes, { other: throwing("box") });
  expect(of(nodes[1])).toBeUndefined();
  expect(of(nodes[0])).toEqual({});
  expect(issues).toEqual([told("nodeTypes.other.box")]);
});
