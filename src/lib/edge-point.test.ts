// What `onedgepoint` hears. The library has one thing under the pointer and tells when another is; with a real mouse:
// site/browser/chosen.spec.ts
import { afterEach, expect, test, vi } from "vitest";
import { cleared, edgeGraph, type Named } from "../../test/edge-stage.ts";

afterEach(cleared);

const one: Named = { id: "e", source: "a", target: "b", label: "binds" };
const two: Named = { id: "f", source: "c", target: "d", label: "drives" };
// Longer than the picture takes to count as at rest, in milliseconds
const LONG = 1000;

async function pointed(props: object = {}) {
  const onedgepoint = vi.fn<(edge: unknown) => void>();
  const onnodepoint = vi.fn<(node: unknown) => void>();
  const it = await edgeGraph([one, two], {
    ...{ onedgepoint, onnodepoint },
    ...props,
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const wait = () => vi.advanceTimersByTimeAsync(LONG);
  await wait();
  let x = 500;
  const at = (to: number) => ({
    ...{ x: to, y: 300 },
    original: new MouseEvent("mousemove", { clientX: to, clientY: 300 }),
    preventSigmaDefault: () => undefined,
  });
  /** The mouse or the pen moves in the drawing */
  const move = () => {
    x += 1;
    it.sigma.mouse.emit("mousemovebody", at(x));
    it.sigma.mouse.emit("mousemove", at(x));
  };
  /** What was told of edges since the last look */
  const told = async () => {
    await wait();
    return onedgepoint.mock.calls.splice(0).map(([edge]) => edge);
  };
  return { ...it, onedgepoint, onnodepoint, move, told };
}

test("the mouse comes to a line: its own edge is told once, and undefined once after it has left", async () => {
  const { pointTo, pointOff, move, told } = await pointed();
  move();
  pointTo(one);
  const heard = await told();
  expect(heard).toEqual([one]);
  expect(heard[0]).toBe(one);
  move();
  expect(await told()).toEqual([]);
  pointOff(one);
  expect(await told()).toEqual([undefined]);
  move();
  expect(await told()).toEqual([]);
});

test("where the line under the pointer has another place in new data, the library has it hovered there, so that it tells when it is left", async () => {
  const it = await pointed();
  it.move();
  it.pointTo(one);
  expect(await it.told()).toEqual([one]);
  await it.set({ edges: [two, one] });
  const hovered = (edge: Named) =>
    (it.sigma.getEdgeState(it.keyOf(edge)) as { isHovered?: boolean })
      .isHovered ?? false;
  expect([hovered(two), hovered(one)]).toEqual([false, true]);
  expect(await it.told()).toEqual([]);
  it.pointOff(one);
  expect(await it.told()).toEqual([undefined]);
});

test("a line that the pointer has left does not look hovered again where it has another place in new data", async () => {
  const it = await pointed();
  it.move();
  it.pointTo(one);
  it.pointOff(one);
  it.sigma.events.emit("leaveStage", {});
  expect((await it.told()).at(-1)).toBeUndefined();
  const before = it.looks(one);
  await it.set({ edges: [two, one] });
  expect(it.looks(one)).toEqual(before);
  expect(it.texts()).toEqual(expect.not.arrayContaining(["binds"]));
  expect(await it.told()).toEqual([]);
});

test("a finger on a line points at nothing, and the mouse after it does", async () => {
  const { pointTo, pointOff, move, sigma, told } = await pointed();
  sigma.touch.emit("touchdown", {
    touches: [{ x: 500, y: 300 }],
    previousTouches: [],
    original: { type: "touchstart", touches: [], changedTouches: [] },
  });
  pointTo(one);
  expect(await told()).toEqual([]);
  pointOff(one);
  move();
  pointTo(one);
  expect(await told()).toEqual([one]);
});

test("what passes under a resting pointer while the picture moves is not told", async () => {
  const { pointTo, pointOff, move, sigma, told, onedgepoint } = await pointed();
  move();
  await vi.advanceTimersByTimeAsync(LONG);
  // The view is on its way, over several pictures
  sigma.set({ x: 0.6 });
  for (let i = 0; i < 6; i += 1) sigma.refresh();
  pointTo(one);
  await vi.advanceTimersByTimeAsync(10);
  pointOff(one);
  expect(await told()).toEqual([]);
  expect(onedgepoint).not.toHaveBeenCalled();
  // At rest, it is what the pointer is on
  move();
  pointTo(two);
  expect(await told()).toEqual([two]);
});

test("a node over a line wins, and is then the only one pointed at", async () => {
  const { pointTo, pointOff, move, sigma, told, onnodepoint } = await pointed();
  move();
  pointTo(one);
  expect(await told()).toEqual([one]);
  // The library tells of what is left and of what is entered together
  move();
  pointOff(one);
  const node = sigma.graph.nodes()[0];
  sigma.setNodeState(node, { isHovered: true });
  sigma.events.emit("enterNode", { node, event: { x: 501, y: 300 } });
  expect(await told()).toEqual([undefined]);
  expect(onnodepoint.mock.calls).toHaveLength(1);
  expect(onnodepoint.mock.calls[0][0]).toMatchObject({ id: "a" });
});

test.each<[string, object]>([
  ["is gone from the data", { edges: [two] }],
  ["is hidden", { showEdge: (edge: Named) => edge.id !== "e" }],
])("undefined is told when the line under the pointer %s", async (_, props) => {
  const { pointTo, move, set, told } = await pointed();
  move();
  pointTo(one);
  expect(await told()).toEqual([one]);
  await set(props);
  expect(await told()).toEqual([undefined]);
});
