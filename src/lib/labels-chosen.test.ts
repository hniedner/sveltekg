// When the labels are chosen anew and when those chosen before stay, and what room they say they take. A node that is
// moved without a word tells the two apart: another choice would have other labels.
import { expect, test } from "vitest";
import {
  COLUMN,
  FAR,
  NEAR,
  PLACES,
  stage,
  withFonts,
} from "../../test/label-stage.ts";

withFonts();

const HUBS = ["Label b", "Label far"];
// The hub goes out of the way of the column's others, which have room for another label then
const AWAY = { x: 0, y: 500 };

test("a drawing without any room from the start has no labels, and has them once there is room", () => {
  const { texts, setRoom } = stage();
  setRoom(0);
  expect(texts()).toEqual([]);
  setRoom(1);
  expect(texts().sort()).toEqual(HUBS);
});

test("in a crowd too the choice is kept while the view stays", () => {
  const { texts, move, it } = stage(COLUMN, PLACES, 3);
  const before = texts();
  // The hub's name stands above its row, where that of c would be
  expect(before).not.toContain("Label c");
  move("b", AWAY);
  expect(texts()).toEqual(before);
  it.changed();
  expect(texts()).toContain("Label c");
});

test("after a picture of another size the labels are those from before it", () => {
  const { it, texts, move, enlarge } = stage();
  const before = texts();
  move("b", AWAY);
  const back = it.keep();
  enlarge(2);
  expect(texts()).toContain("Label a");
  enlarge(1 / 2);
  back();
  expect(texts()).toEqual(before);
});

test("the labels are chosen anew when the nodes have arrived, and not in a step on their way", () => {
  const { it, texts, move } = stage();
  const before = texts();
  it.moved({ arrived: false });
  move("b", AWAY);
  it.arrive(false);
  expect(texts()).toEqual(before);
  it.arrive(true);
  expect(texts()).toContain("Label a");
});

test("the graph is drawn again when the keyboard goes to a node, and when it leaves", () => {
  const { current, redraw } = stage();
  current("a");
  expect(redraw).toHaveBeenCalledTimes(1);
  current(undefined);
  expect(redraw).toHaveBeenCalledTimes(2);
});

test("the room a label is said to take ends where the label does", () => {
  const { it, text, spot } = stage();
  const wanted = HUBS.map((of, i) => {
    const { x, width } = text(of)!;
    return x + width - spot(["b", "far"][i]).x;
  });
  const reaches = it
    .ends(FAR)
    .filter(({ from }) => from <= FAR)
    .map(({ right }) => right);
  expect(reaches).toHaveLength(HUBS.length);
  reaches.forEach((reach, i) => expect(reach).toBeCloseTo(wanted[i], 10));
});

test("the room for labels is that of the font the element has by then, also before they are drawn in it", () => {
  const { it, element, texts } = stage();
  texts();
  const longest = () => Math.max(...it.ends(FAR).map(({ right }) => right));
  const before = longest();
  element.style.font = "32px Georgia";
  expect(longest()).toBeGreaterThan(before + 50);
});

test("a label that shows from the very zoom the whole graph has is drawn there, and has room made for it", () => {
  // Rows of 16 pixels that are 18 apart when the graph is whole, and too close at each step further away
  const nodes = ["a", "b"].map((id) => ({ id, label: `Label ${id}` }));
  const places = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 0, y: 18 }],
  ]);
  const { it, texts, zoomTo } = stage({ nodes, edges: [] }, places);
  expect(texts()).toEqual(["Label a", "Label b"]);
  const room = () => it.ends(FAR).filter(({ from }) => from <= FAR);
  expect(room()).toHaveLength(2);
  // And no sooner
  zoomTo(0.8 * FAR);
  expect(texts()).toEqual(["Label a"]);
});

test("the room that some nodes are said to take is that of their own names which show at a zoom, whatever the view shows now", () => {
  const { it, keys, text, spot, texts, zoomTo } = stage();
  expect(texts().sort()).toEqual(HUBS);
  // From afar only the hub has its name among these
  const rights = (zoom: number) =>
    it.reach(keys("a", "b"), zoom, FAR / zoom).map(({ right }) => right);
  const wanted = (id: string) => {
    const { x, width } = text(`Label ${id}`)!;
    return x + width - spot(id).x;
  };
  const far = rights(FAR);
  expect(far).toHaveLength(1);
  expect(far[0]).toBeCloseTo(wanted("b"), 10);
  const near = rights(NEAR);
  zoomTo(NEAR);
  expect(near).toHaveLength(2);
  ["a", "b"].forEach((id, i) => expect(near[i]).toBeCloseTo(wanted(id), 10));
});

test("while the nodes are on their way no name is said to take room", () => {
  const { it, keys, texts } = stage();
  texts();
  it.moved({ arrived: false });
  expect(it.reach(keys("b"), FAR, 1)).toEqual([]);
});

test("in a view whose letters are smaller, the room said for names is that of each where it is written", () => {
  const nodes = ["a", "b"].map((id) => ({ id, label: `Label ${id}` }));
  const places = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 0, y: 18 }],
  ]);
  const { it, keys, text, spot, pan, resize, setShare } = stage(
    { nodes, edges: [] },
    places,
  );
  // So small a view has two nodes fill it: nodes and letters are drawn smaller, and the
  // names are looked for as for full letters that much closer, from where both show
  resize(200, 200);
  pan(0, -450);
  setShare(0.5);
  expect(text("Label a")?.height).toBeCloseTo(0.85 * 16);
  const written = ["a", "b"].map((id) => {
    const { x, width } = text(`Label ${id}`)!;
    return x + width - spot(id).x;
  });
  const said = it.reach(keys("a", "b"), FAR, 1).map(({ right }) => right);
  expect(said).toHaveLength(2);
  said.forEach((right, i) => expect(right).toBeCloseTo(written[i], 10));
});
