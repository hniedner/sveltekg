// What the drawing library finds late, or a second time, and what happens while the mouse or the picture is on the move.
// Which node is pointed at otherwise: pointing.test.ts.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LONG, stage } from "../../test/pointing-stage.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("what the library finds after the mouse has left the drawing does not look hovered", async () => {
  const { point, over, leave, told, looks } = stage();
  point("a");
  await told();
  leave();
  await told(LONG);
  over("b");
  expect(await told(LONG)).toEqual([]);
  expect(looks()).toEqual([]);
});

test("in a picture at rest what the library finds is pointed at, however many pictures come after the move", async () => {
  const { move, over, frames, told } = stage();
  move();
  frames(10);
  over("a");
  expect(await told()).toEqual(["a"]);
});

test("a mouse that moves again within a few pictures has not rested in between", async () => {
  const { draw, move, spot, over, frames, told } = stage();
  draw(["a", "b", "c"], false);
  move();
  const passed = spot();
  frames(4);
  move();
  over("c", passed);
  expect(await told()).toEqual(["c"]);
});

test("a mouse that has moved straight down is no longer where it rested", async () => {
  const { draw, point, move, over, frames, told } = stage();
  draw(["a", "b", "c"], false);
  point();
  frames(10);
  move(true);
  over("c");
  expect(await told()).toEqual(["c"]);
});

test("a view that moves on does not take the mouse's own move from it", async () => {
  const { camera, move, over, told } = stage();
  camera(true);
  move();
  camera(true);
  over("a");
  expect(await told()).toEqual(["a"]);
});

test("a view that is moved again and again is not at rest until a while after the last move", async () => {
  const { point, camera, over, told } = stage();
  point();
  await told(LONG);
  camera();
  over("a");
  expect(await told(60)).toEqual([]);
  camera();
  expect(await told(60)).toEqual([]);
  expect(await told(LONG)).toEqual(["a"]);
});

test("a mouse that moves on over the node it is on leaves it pointed at", async () => {
  const { point, move, told, looks } = stage();
  point("a");
  await told();
  move();
  expect(await told()).toEqual([]);
  expect(looks()).toEqual(["a"]);
});

test("a node that is let go inside the drawing stays the pointed one", async () => {
  const { point, tell, told, looks } = stage();
  point("a");
  await told();
  tell("nodeDragEnd", { node: "a" });
  expect(await told()).toEqual([]);
  expect(looks()).toEqual(["a"]);
});

test("a ring that is put where it is already takes nothing from the pointer, which came after it", async () => {
  const { it, point, told } = stage();
  it.ring("b");
  point("c");
  await told();
  it.ring("b");
  expect(await told()).toEqual([]);
});

test("who draws is told which node looks hovered, to keep it large, and when none does", async () => {
  const { point, leave, told, large } = stage();
  point("a");
  await told();
  expect(large()).toEqual(["a"]);
  leave();
  await told();
  expect(large()).toEqual([]);
});

test("a drawing that ends while its nodes are on their way leaves no clock running", async () => {
  const { draw, tell, told } = stage();
  draw(["a", "b", "c"], false);
  tell("kill");
  await told(LONG);
  expect(vi.getTimerCount()).toBe(0);
});
