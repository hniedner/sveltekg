// The radial layout and edges from a node to itself: they rank nothing and move nothing.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { layOut } from "./layout.ts";

// Above `m`: its parent and that one's two parents. Beside it: children, one of them with its own
const IDS = "m p q r a b c d";
const EDGES = "m>p p>q p>r a>m b>m c>m d>a";

test("a loop on any node leaves every node where it was", () => {
  const places = (edges: string) => [
    ...layOut(graph(IDS, edges), "radial", { center: ["m"] }),
  ];
  const loops = IDS.split(" ").map((id) => `${id}>${id}`);
  expect(places(`${loops.join(" ")} ${EDGES}`)).toEqual(places(EDGES));
});
