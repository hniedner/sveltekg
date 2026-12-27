// The names of a graph that has changed in a view that showed all of it: they count as far as they have room where the
// graph is shown whole.
import { expect, test, vi } from "vitest";
import {
  endAt,
  inLine,
  rows,
  SCREEN,
  staged,
  type Ends,
  zoomOf,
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

// In a graph of more than 150 nodes all names are not chosen in one go to find out whether the view still shows all

// So many in a row, whose last name is so many pixels long once it has changed; counts how often all names are asked for
function counted(count: number) {
  const row = inLine(count);
  const end = row.places.get(`n${count - 1}`)!;
  let long = 0;
  const ends = vi.fn<Ends>(() => [endAt(end, long)]);
  const seen = staged(row.data, row.places, 10, { ends });
  return {
    ...{ ...seen, ...row, ends },
    rename: (to: number) => {
      seen.show(row.data, row.places);
      long = to;
      ends.mockClear();
      seen.arrive(row.places);
    },
  };
}

test("of 150 nodes the names decide too whether all is still in view", () => {
  const { rename, glides } = counted(150);
  rename(200);
  expect(glides).toHaveLength(1);
});

test("of 151 nodes in view a change asks for no names at all, and a long one moves nothing", () => {
  const { rename, glides, ends, it } = counted(151);
  const before = it.spots();
  rename(200);
  expect(ends).not.toHaveBeenCalled();
  expect(glides).toEqual([]);
  expect(it.spots()).toEqual(before);
});

test("of 151 nodes one whose disc is partly beyond the edge, though its middle is not, has the view glide", () => {
  const { data, places } = rows(151);
  const seen = staged(data, places);
  const { x } = seen.it.spot("n0")!;
  const zoom = zoomOf(seen) / 80;
  const at = places.get("n0")!;
  const moved = new Map(places).set("n0", {
    ...at,
    x: at.x + (SCREEN.width - 0.5 - x) / zoom / 80,
  });
  seen.show(data, moved);
  seen.arrive(moved);
  expect(seen.glides).toHaveLength(1);
});

test("of 151 nodes that have shrunk the names are asked for no more than it takes to show them whole", () => {
  const { data, places } = rows(151);
  const ends = vi.fn<Ends>(() => []);
  const seen = staged(data, places, 10, { ends });
  const small = new Map(
    [...places].map(([id, { x, y }]) => [id, { x: x / 10, y: y / 10 }]),
  );
  ends.mockClear();
  seen.it.fit(small);
  const forWhole = ends.mock.calls.length;
  seen.it.fit(places);
  seen.show(data, small);
  ends.mockClear();
  seen.arrive(small);
  expect(seen.glides).toHaveLength(1);
  expect(ends).toHaveBeenCalledTimes(forWhole);
});

test("of a graph that is still all in view the names are not chosen a second time, for the whole", () => {
  const { rename, glides, ends } = counted(150);
  rename(0);
  expect(glides).toEqual([]);
  expect(ends).toHaveBeenCalledTimes(1);
});

// A graph that is wider than what the view shows of it once it has grown
const WIDER = new Map(
  [...places].map(([id, { x, y }]) => [id, { x: 3 * x, y }]),
);

// A button is held, and what has grown waits for it to be let go
function held() {
  const seen = staged(data, places);
  seen.it.press();
  seen.show(data, WIDER);
  seen.arrive(WIDER);
  return seen;
}

test("what waited for a button to be let go is dropped when the whole graph is shown meanwhile", () => {
  const { it, replace } = held();
  replace(data, places);
  it.fit(places);
  const before = it.spots();
  it.lift();
  expect(it.spots()).toEqual(before);
});

test("what waited for a button to be let go is dropped when the graph changes again, until that change has arrived", () => {
  const { it, show } = held();
  show(data, places);
  const before = it.spots();
  it.lift();
  expect(it.spots()).toEqual(before);
});

test("a press and release after a change that moved nothing moves nothing, though the names need less room by then", () => {
  let long = 200;
  const ends: Ends = () => [endAt(last, long)];
  const seen = staged(data, places, 10, { ends });
  seen.show(data, places);
  long = 0;
  seen.arrive(places);
  const before = seen.it.spots();
  seen.it.press();
  seen.it.lift();
  expect(seen.it.spots()).toEqual(before);
});

test("finding that a long name has no room in the whole graph either leaves the nodes drawn as large as before", () => {
  const row = inLine(18);
  const end = row.places.get("n17")!;
  let long = 0;
  const ends: Ends = () => [endAt(end, long)];
  const seen = staged(row.data, row.places, 10, { ends });
  seen.show(row.data, row.places);
  long = 5000;
  const before = seen.it.share();
  seen.arrive(row.places);
  expect(seen.glides).toEqual([]);
  expect(seen.it.share()).toBe(before);
});
