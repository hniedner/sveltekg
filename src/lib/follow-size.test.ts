// The drawing follows the size of its element and the pixels of the screen, until it is ended. What is seen then is in
// site/browser/first-size.spec.ts and labels.spec.ts.
import { afterEach, expect, test, vi } from "vitest";
import { followSize } from "./follow-size.ts";

afterEach(() => vi.unstubAllGlobals());

// The browser's own, of which each tells once it is asked to
function screen() {
  const sizes = new Set<() => void>();
  const ratios = new Set<() => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly tell: () => void;
      constructor(tell: () => void) {
        this.tell = tell;
      }
      observe() {
        sizes.add(this.tell);
      }
      disconnect() {
        sizes.delete(this.tell);
      }
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: (_: string, tell: () => void) => ratios.add(tell),
    removeEventListener: (_: string, tell: () => void) => ratios.delete(tell),
  }));
  const all = (told: Set<() => void>) => () => {
    [...told].forEach((tell) => tell());
  };
  const ratio = (to: number) => {
    vi.stubGlobal("devicePixelRatio", to);
    all(ratios)();
  };
  return { resize: all(sizes), ratio };
}

test("another size and other pixels of the screen have all drawn at once: its canvases first, then the lines' widths, then the picture", () => {
  const { resize, ratio } = screen();
  const done: string[] = [];
  const element = document.createElement("div");
  const size = { width: 100, height: 100 };
  for (const side of ["Width", "Height"] as const)
    for (const kind of ["client", "offset"])
      Object.defineProperty(element, `${kind}${side}`, {
        get: () => size[side === "Width" ? "width" : "height"],
      });
  const end = followSize(
    {
      // By force: by itself the library leaves them where only the pixels of the screen are others
      resize: (force) => done.push(`resize ${force}`),
      refresh: () => done.push("refresh"),
    },
    { resized: () => undefined },
    { sight: () => done.push("sight") } as never,
    element,
    { sample: document.createElement("span"), rest: () => undefined },
  );
  done.length = 0;
  const all = ["resize true", "sight", "refresh"];
  size.width = 200;
  resize();
  expect(done.splice(0)).toEqual(all);
  ratio(2);
  expect(done.splice(0)).toEqual(all);
  end();
  size.width = 300;
  resize();
  ratio(3);
  expect(done).toEqual([]);
});

test("once a size is at rest the names are told, and it is they who have the graph fitted into it", async () => {
  const { resize } = screen();
  const done: string[] = [];
  const element = document.createElement("div");
  for (const side of ["clientWidth", "clientHeight"])
    Object.defineProperty(element, side, { value: 100 });
  const end = followSize(
    { resize: () => undefined, refresh: () => undefined },
    { resized: () => done.push("fitted") },
    { sight: () => undefined } as never,
    element,
    {
      sample: document.createElement("span"),
      rest: (fit) => {
        done.push("names");
        fit();
      },
    },
  );
  resize();
  resize();
  expect(done).toEqual([]);
  await vi.waitFor(() => expect(done).toEqual(["names", "fitted"]));
  end();
});

test("the first size of an element that had none has the graph fitted into it at once, before the picture, and the next ones at rest", () => {
  const { resize } = screen();
  const done: string[] = [];
  const element = document.createElement("div");
  let side = 0;
  for (const name of ["clientWidth", "clientHeight"])
    Object.defineProperty(element, name, { get: () => side });
  const end = followSize(
    { resize: () => undefined, refresh: () => done.push("picture") },
    { resized: () => done.push("fitted") },
    { sight: () => undefined } as never,
    element,
    { sample: document.createElement("span"), rest: () => undefined },
  );
  resize();
  expect(done).toEqual([]);
  side = 100;
  resize();
  expect(done.splice(0)).toEqual(["fitted", "picture"]);
  side = 200;
  resize();
  expect(done).toEqual(["picture"]);
  end();
});
