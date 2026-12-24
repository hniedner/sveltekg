// The names of a graph that has changed in a view that showed all of it: they count as far as they have room where the
// graph is shown whole.
import { expect, test } from "vitest";
import {
  endAt,
  inLine,
  SCREEN,
  staged,
  type Ends,
} from "../../test/view-stage.ts";

const { data, places } = inLine(10);
const last = places.get("n9")!;

// A row whose last name is so many pixels long once it has changed, though no node is elsewhere
function renamed(long: number, from = 0) {
  let now = 0;
  const ends: Ends = () => [endAt(last, now, from)];
  const seen = staged(data, places, 10, { ends });
  const before = seen.it.spots();
  seen.show(data, places);
  now = long;
  seen.arrive(places);
  return { ...seen, before };
}

test("a name that is beyond the edge by then has the view glide to where all of it is seen", () => {
  const { it, glides } = renamed(200);
  expect(glides).toHaveLength(1);
  expect(it.spot("n9")!.x + 200).toBeLessThanOrEqual(SCREEN.width);
});

test.each([
  ["has room in the view as it is", 20, 0],
  ["has no room in the whole graph either", 5000, 0],
  ["only shows closer", 200, 1000],
])("a name that %s moves nothing", (_, long, from) => {
  const { it, glides, before } = renamed(long, from);
  expect(glides).toEqual([]);
  expect(it.spots()).toEqual(before);
});
