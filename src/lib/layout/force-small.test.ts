// A small force graph, and one without nodes, as it is seen at the end.
import { expect, test } from "vitest";
import { force, SeenForce } from "./force-seen.ts";
import { UNSEEN } from "./seen.ts";
import { settle } from "./settle.ts";
import { frames, runFrames } from "../../../test/frames.ts";
import { distance, graph } from "../../../test/graphs.ts";

test.each([2, 3, 5])(
  "of %i nodes, joined to the first, the edges are long enough to be seen and short enough to be followed",
  (count) => {
    const ids = Array.from({ length: count }, (_, i) => `n${i}`);
    const at = force(
      graph(
        ids.join(" "),
        ids
          .slice(1)
          .map((id) => `${id}>n0`)
          .join(" "),
      ),
    );
    for (const id of ids.slice(1)) {
      expect(distance(at.get(id)!, at.get("n0")!)).toBeGreaterThan(60);
      expect(distance(at.get(id)!, at.get("n0")!)).toBeLessThan(250);
    }
  },
);

test("the frames that settle a graph without nodes end at once, with nothing to show", () => {
  const run = new SeenForce({ nodes: [], edges: [] }, UNSEEN);
  const queue = frames();
  const seen: boolean[] = [];
  // As the drawing does, which takes a step in its first frame whether the run is done or not
  settle(run, { now: () => 0, frame: queue.frame }, (done) => seen.push(done));
  runFrames(queue);
  expect(seen).toEqual([true]);
  expect(run.places().size).toBe(0);
});
