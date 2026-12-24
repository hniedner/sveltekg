// Which node is told as pointed at, and which one looks so, by what the drawing library tells. With the library itself:
// site/browser/pointing.spec.ts
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { pointing } from "./pointing.ts";
import type { GraphNode } from "./types.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

// Longer than a scene takes to count as at rest
const LONG = 1000;

function stage() {
  const [sigma, camera, mouse, fingers] = [1, 2, 3, 4].map(
    () => new EventEmitter(),
  );
  let ids = ["a", "b", "c"];
  let isGliding = false;
  const looks = new Set<string>();
  const container = new EventTarget();
  // What the library has hovered: it tells of another one only
  let under: string | undefined;
  const library = Object.assign(sigma, {
    getGraph: () => ({ hasNode: (key: string) => ids.includes(key) }),
    getCamera: () => Object.assign(camera, { isAnimating: () => isGliding }),
    getMouseCaptor: () => mouse,
    getTouchCaptor: () => fingers,
    getContainer: () => container,
    setNodeState(
      key: string,
      state: { pointed?: boolean; isHovered?: boolean },
    ) {
      if (state.isHovered === false && under === key) under = undefined;
      if (state.pointed === undefined) return;
      if (state.pointed) looks.add(key);
      else looks.delete(key);
    },
  });
  const it = pointing(
    library as unknown as Parameters<typeof pointing>[0],
    (key) => ({ id: key, label: key }),
    () => undefined,
  );
  const heard: (string | undefined)[] = [];
  const hear = (node: GraphNode | undefined) => void heard.push(node?.id);
  const deaf = it.hear(hear);
  // All is at rest at first
  vi.advanceTimersByTime(LONG);
  // The library tells of a node that is left and of the next one together
  // Where the mouse is
  let spot = { x: 0, y: 0 };
  const move = () => {
    spot = { x: spot.x + 1, y: 0 };
    mouse.emit("mousemove", spot);
  };
  const over = (key?: string, event = spot) => {
    if (key === under) return;
    if (under !== undefined) sigma.emit("leaveNode", { node: under });
    under = key;
    if (key !== undefined) sigma.emit("enterNode", { node: key, event });
  };
  return {
    ...{ it, over, hear, deaf },
    /** The mouse comes to a node, or beside them */
    point: (key?: string) => {
      move();
      over(key);
    },
    /** The mouse moves, and the library has yet to look what is there */
    move,
    /** Where the mouse is by now */
    spot: () => spot,
    /** The browser takes the pointer for itself, as to scroll the page by it */
    cancel: () => void container.dispatchEvent(new Event("pointercancel")),
    /** So many pictures are drawn */
    frames: (count: number) => {
      for (let i = 0; i < count; i += 1) sigma.emit("afterRender");
    },
    leave: () => {
      over();
      sigma.emit("leaveStage");
    },
    tell: (name: string, what?: object) => void sigma.emit(name, what),
    touch: (key: string) => {
      fingers.emit("touchdown");
      over(key);
    },
    /** The camera is somewhere else, on its way or there */
    camera: (isOnItsWay = false) => {
      isGliding = isOnItsWay;
      camera.emit("updated");
    },
    draw: (next: string[], arrived = true) => {
      ids = next;
      // Of a node that is gone the library tells nothing, and forgets its state
      looks.forEach((key) => next.includes(key) || looks.delete(key));
      if (under !== undefined && !next.includes(under)) under = undefined;
      it.shown(!arrived);
    },
    /** What was told since the last look, by the end of the task, or once all is at rest */
    told: async (later = 0) => {
      await vi.advanceTimersByTimeAsync(later);
      return heard.splice(0);
    },
    looks: () => [...looks].sort(),
  };
}

test("the node the pointer comes to is told, and none when it leaves; it is the one that looks so", async () => {
  const { point, leave, told, looks } = stage();
  point("a");
  expect(await told()).toEqual(["a"]);
  expect(looks()).toEqual(["a"]);
  leave();
  expect(await told()).toEqual([undefined]);
  expect(looks()).toEqual([]);
});

test("from one node straight to the next there is one call", async () => {
  const { point, told, looks } = stage();
  point("a");
  await told();
  point("b");
  expect(await told()).toEqual(["b"]);
  expect(looks()).toEqual(["b"]);
});

test("the pointer on a node, the ring on another: the last that came is told, and when it ends the other one", async () => {
  const { it, point, told, looks } = stage();
  point("a");
  await told();
  it.ring("b");
  expect(await told()).toEqual(["b"]);
  // The ring is its own look
  expect(looks()).toEqual([]);
  it.ring("c");
  expect(await told()).toEqual(["c"]);
  it.ring(undefined);
  expect(await told()).toEqual(["a"]);
  expect(looks()).toEqual(["a"]);
  it.ring("b");
  await told();
  point("c");
  expect(await told()).toEqual(["c"]);
  point();
  expect(await told()).toEqual(["b"]);
  it.ring(undefined);
  expect(await told()).toEqual([undefined]);
});

test("the pointer and the ring on one node: it is told once, and none when both have left", async () => {
  const { it, point, told } = stage();
  point("a");
  it.ring("a");
  expect(await told()).toEqual(["a"]);
  point();
  expect(await told()).toEqual([]);
  it.ring(undefined);
  expect(await told()).toEqual([undefined]);
});

test("while the view glides, none is told when the node leaves the pointer, those that pass are not, and at rest the one there is, once", async () => {
  const { camera, point, over, told, looks } = stage();
  point("a");
  await told();
  camera(true);
  // Still there
  expect(await told(LONG)).toEqual([]);
  over();
  expect(await told(LONG)).toEqual([undefined]);
  over("b");
  expect(await told(LONG)).toEqual([]);
  expect(looks()).toEqual([]);
  over("c");
  camera();
  expect(await told(LONG)).toEqual(["c"]);
  expect(looks()).toEqual(["c"]);
});

test("the same while the nodes are on their way, however far apart their pictures are", async () => {
  const { it, draw, over, point, told } = stage();
  point("a");
  await told();
  draw(["a", "b", "c"], false);
  over("b");
  expect(await told(LONG)).toEqual([undefined]);
  it.moved(true);
  over("c");
  expect(await told(LONG)).toEqual([]);
  it.moved(false);
  expect(await told(LONG)).toEqual(["c"]);
});

test("a node that the mouse itself comes to is told at once while the picture moves, and what passes under it after that is not", async () => {
  const { draw, point, over, frames, told, looks } = stage();
  draw(["a", "b", "c"], false);
  point("a");
  expect(await told()).toEqual(["a"]);
  expect(looks()).toEqual(["a"]);
  point("b");
  expect(await told()).toEqual(["b"]);
  frames(10);
  over("c");
  expect(await told(LONG)).toEqual([undefined]);
  expect(looks()).toEqual([]);
});

test("a mouse that moves once a node has passed under it is on what the library finds there then, and has not been on that node", async () => {
  const { draw, point, over, frames, move, told } = stage();
  point();
  draw(["a", "b", "c"], false);
  frames(10);
  over("c");
  expect(await told(LONG)).toEqual([]);
  move();
  expect(await told()).toEqual([]);
  over("c");
  expect(await told()).toEqual(["c"]);
  frames(10);
  over("a");
  expect(await told()).toEqual([undefined]);
  move();
  over("b");
  expect(await told()).toEqual(["b"]);
});

test("what the library finds late, where the mouse had rested before it moved, is not pointed at; where it is now, that is", async () => {
  const { draw, point, over, frames, move, spot, told, looks } = stage();
  point();
  draw(["a", "b", "c"], false);
  frames(10);
  const rested = spot();
  move();
  over("c", rested);
  expect(await told()).toEqual([]);
  expect(looks()).toEqual([]);
  over("b");
  expect(await told()).toEqual(["b"]);
  // Moved on the node that has come there
  frames(10);
  over();
  await told();
  const there = spot();
  move();
  over("c", there);
  expect(await told()).toEqual([]);
  over("c");
  expect(await told()).toEqual(["c"]);
});

test("what the library finds a few pictures after the mouse has moved is where the mouse has come to", async () => {
  const { draw, move, over, frames, told } = stage();
  draw(["a", "b", "c"], false);
  move();
  frames(3);
  over("a");
  expect(await told()).toEqual(["a"]);
});

test("a node that a move of the view brings under the resting pointer takes nothing from the ring", async () => {
  const { it, camera, point, over, told } = stage();
  point();
  it.ring("b");
  await told();
  camera();
  over("c");
  expect(await told(LONG)).toEqual([]);
  it.ring(undefined);
  expect(await told()).toEqual(["c"]);
});

test("a pointed node that is no longer drawn is told as none, or the one that is there now", async () => {
  const { draw, over, point, told } = stage();
  point("a");
  await told();
  draw(["b", "c"]);
  expect(await told()).toEqual([undefined]);
  over("b");
  expect(await told(LONG)).toEqual(["b"]);
});

test("a node that is drawn again after the pointer has gone is not pointed at", async () => {
  const { draw, point, told, looks } = stage();
  point("a");
  await told();
  draw(["b", "c"]);
  point();
  await told(LONG);
  draw(["a", "b", "c"]);
  expect(await told(LONG)).toEqual([]);
  expect(looks()).toEqual([]);
});

test("other data with the node in it tell nothing", async () => {
  const { draw, point, told } = stage();
  point("a");
  await told();
  draw(["a", "b"]);
  expect(await told(LONG)).toEqual([]);
});

test("a dragged node stays the pointed one, but not outside the drawing, nor once it is let go there", async () => {
  const { point, tell, told, looks } = stage();
  point("a");
  await told();
  // The library has it hovered to the end of the drag
  tell("leaveStage");
  expect(await told()).toEqual([undefined]);
  point("a");
  expect(await told()).toEqual(["a"]);
  tell("leaveStage");
  tell("nodeDragEnd", { node: "a" });
  expect(await told()).toEqual([undefined]);
  expect(looks()).toEqual([]);
});

test("a touch is told of nothing, though the node looks pointed at; the mouse is told again after it", async () => {
  const { point, touch, told, looks } = stage();
  touch("a");
  expect(await told(LONG)).toEqual([]);
  expect(looks()).toEqual(["a"]);
  point("b");
  expect(await told()).toEqual(["b"]);
  touch("c");
  expect(await told()).toEqual([undefined]);
});

test("who stops listening is told none, and who listens anew what is there once the picture is at rest", async () => {
  const { it, deaf, hear, point, told } = stage();
  point("a");
  it.ring("b");
  await told();
  deaf();
  expect(await told()).toEqual([undefined]);
  point("c");
  expect(await told(LONG)).toEqual([]);
  it.hear(hear);
  expect(await told(LONG)).toEqual(["c"]);
});

test("who has been told of none is told nothing when it stops listening", async () => {
  const { deaf, told } = stage();
  deaf();
  expect(await told(LONG)).toEqual([]);
});

test("a drawing that has come to its end is asked for nothing any more", async () => {
  const { camera, point, tell, told, looks } = stage();
  point("a");
  await told();
  camera();
  point("b");
  tell("kill");
  await told(LONG);
  expect(looks()).toEqual(["a"]);
});

test("a pen that the browser takes for itself points at nothing, until it comes again", async () => {
  const { point, over, cancel, camera, told, looks } = stage();
  point("a");
  expect(await told()).toEqual(["a"]);
  cancel();
  expect(await told()).toEqual([undefined]);
  expect(looks()).toEqual([]);
  // The page scrolls, and the library still looks at where the pen was
  camera();
  over("b");
  expect(await told(LONG)).toEqual([]);
  expect(looks()).toEqual([]);
  point("b");
  expect(await told(LONG)).toEqual(["b"]);
});

test("a node that a finger scrolls the page over is told of nothing, and looks so no more; tapped after that it does", async () => {
  const { touch, cancel, told, looks } = stage();
  touch("a");
  await told();
  cancel();
  expect(await told(LONG)).toEqual([]);
  expect(looks()).toEqual([]);
  touch("a");
  expect(await told(LONG)).toEqual([]);
  expect(looks()).toEqual(["a"]);
});

test("a mouse that comes after a tap on a node is not on that", async () => {
  const { touch, move, over, told, looks } = stage();
  touch("a");
  await told(LONG);
  // The library has yet to look where it is
  move();
  move();
  expect(await told()).toEqual([]);
  over("b");
  expect(await told(LONG)).toEqual(["b"]);
  expect(looks()).toEqual(["b"]);
});

test("a node that a finger touches looks pointed at also while the nodes are on their way", async () => {
  const { draw, touch, told, looks } = stage();
  draw(["a", "b", "c"], false);
  touch("a");
  expect(await told()).toEqual([]);
  expect(looks()).toEqual(["a"]);
});

test("a node that is pointed at from outside looks so beside the pointer's, as soon as it is drawn, and is never told", async () => {
  const { it, draw, point, told, looks } = stage();
  it.point("a");
  expect(await told()).toEqual([]);
  expect(looks()).toEqual(["a"]);
  point("b");
  expect(await told()).toEqual(["b"]);
  expect(looks()).toEqual(["a", "b"]);
  // The one that the drawing itself has told, as where the application holds both in one variable
  it.point("b");
  expect(await told()).toEqual([]);
  expect(looks()).toEqual(["b"]);
  it.point(undefined);
  expect(await told()).toEqual([]);
  expect(looks()).toEqual(["b"]);
  it.point("d");
  await told();
  draw(["b", "d"]);
  expect(await told(LONG)).toEqual([]);
  expect(looks()).toEqual(["b", "d"]);
});
