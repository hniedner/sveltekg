// What becomes of `path` in the style of edges that is no way of a line, and of one in a stored look.
import { expect, test } from "vitest";
import { readLook, writeLook } from "./look.ts";
import { resolveStyles } from "./style.ts";

const edges = [{ source: "a", target: "b", type: "one" }];
const told = (path: unknown) =>
  resolveStyles(
    { nodes: [], edges },
    { graphStyle: { edgeTypes: { one: { path } } } as object },
  );

test.each(["zigzag", "arc", "", 1, null, ["curved"], "x".repeat(9999)])(
  "a way that there is none of is told and left out: %j",
  (path) => {
    const { issues, edges: looks } = told(path);
    expect(issues).toMatchObject([
      { kind: "unusable-style", field: "edgeTypes.one.path", value: path },
    ]);
    expect(looks[0].path).toBeUndefined();
  },
);

test.each(["straight", "curved", "horizontal", "vertical"])(
  "`%s` is a way, and a stored look keeps it",
  (path) => {
    expect(told(path).issues).toEqual([]);
    const graphStyle = {
      edge: { path },
      edgeTypes: { one: { path } },
    } as object;
    const { look, issues } = readLook(writeLook({ graphStyle }));
    expect(issues).toEqual([]);
    expect(look.graphStyle).toEqual(graphStyle);
  },
);

test("a stored look with `curved` is read as ever", () => {
  const graphStyle = { edge: { curved: true } };
  expect(readLook(writeLook({ graphStyle })).look.graphStyle).toEqual(
    graphStyle,
  );
});
