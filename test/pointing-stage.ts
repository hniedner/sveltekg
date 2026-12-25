// What pointing.ts is told by, as a fake of the drawing library that has one node hovered at a time and tells of another
// one only. Its tests use fake timers.
import { EventEmitter } from "node:events";
import { vi } from "vitest";
import { pointing } from "../src/lib/pointing.ts";
import type { GraphNode } from "../src/lib/types.ts";

// Longer than a scene takes to count as at rest
export const LONG = 1000;

export function stage() {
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
  let large: string[] = [];
  const it = pointing(
    library as unknown as Parameters<typeof pointing>[0],
    (key) => ({ id: key, label: key }),
    (keys) => void (large = keys),
  );
  const heard: (string | undefined)[] = [];
  const hear = (node: GraphNode | undefined) => void heard.push(node?.id);
  const deaf = it.hear(hear);
  // All is at rest at first
  vi.advanceTimersByTime(LONG);
  // Where the mouse is
  let spot = { x: 0, y: 0 };
  const move = (isDown = false) => {
    spot = isDown ? { ...spot, y: spot.y + 1 } : { ...spot, x: spot.x + 1 };
    mouse.emit("mousemove", spot);
  };
  // The library tells of a node that is left and of the next one together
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
    /** The nodes that who draws was last told look hovered, to keep them large */
    large: () => large,
  };
}
