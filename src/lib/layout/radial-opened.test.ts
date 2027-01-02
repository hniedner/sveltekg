// What a reader opens on a phone: many nodes under a neighbour of the middle, whose rows stand close.
import { expect, test } from "vitest";
import { wholeView } from "../../../test/whole-view.ts";

const under = (id: string, count: number, first: string) =>
  Array.from({ length: count }, (_, i) => ({ id: `${first}${i}`, over: id }));

test.each(["lead to the middle", "lead away from it"])(
  "on a phone, where edges %s, the neighbours that many others hang on have their names",
  (how) => {
    const hung = [
      ...under("m", 10, "n"),
      ...under("n3", 9, "a"),
      ...under("n7", 12, "b"),
    ];
    const edges = hung.map(({ id, over }) =>
      how === "lead to the middle"
        ? { source: id, target: over }
        : { source: over, target: id },
    );
    const nodes = ["m", ...hung.map(({ id }) => id)].map((id) => ({
      id,
      label: `The name of ${id}`,
    }));
    const { drawn, names } = wholeView(
      { nodes, edges },
      {
        view: { width: 390, height: 520 },
        layout: "radial",
        options: { center: ["m"] },
      },
    );
    expect(drawn!.sizes!.isOne).toBe(true);
    const named = names().map(({ id }) => id);
    expect(named).toEqual(expect.arrayContaining(["m", "n3", "n7"]));
  },
);
