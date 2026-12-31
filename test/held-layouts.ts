// A page on which no layout has been loaded yet, and the modules of the layouts that arrive when the test has them
// arrive. This file alone names which modules the layouts come by: where the code loads them by others, change
// LAYOUT_MODULES and nothing else.
import { vi } from "vitest";

export const LAYOUT_MODULES = {
  force: "../src/lib/layout/force-seen.ts",
  hierarchy: "../src/lib/layout/hierarchy.ts",
  radial: "../src/lib/layout/radial.ts",
  boxes: "../src/lib/box/sizer.ts",
} as const;

export type Fetched = keyof typeof LAYOUT_MODULES;

/** Lets what was started run, as far as it can without a module that is held back */
export async function ticks(): Promise<void> {
  for (let i = 0; i < 10; i += 1)
    await new Promise((done) => setTimeout(done, 0));
}

/**
 * Every module is loaded anew, those of the component too: take the component and `flushSync` from here, not by an
 * import of your own
 */
export async function coldPage() {
  vi.resetModules();
  const asked = new Set<Fetched>();
  const gates = new Map<Fetched, Promise<void>>();
  const opens = new Map<Fetched, () => void>();
  const loaded = new Map<Fetched, Promise<unknown>>();
  const failing = new Map<Fetched, number>();
  const requests = new Map<Fetched, number>();
  for (const name of Object.keys(LAYOUT_MODULES) as Fetched[])
    vi.doMock(LAYOUT_MODULES[name], async (importOriginal) => {
      asked.add(name);
      await gates.get(name);
      requests.set(name, (requests.get(name) ?? 0) + 1);
      const left = failing.get(name) ?? 0;
      failing.set(name, left - 1);
      if (left > 0) throw new Error(`no ${name}`);
      const module = importOriginal();
      loaded.set(name, module);
      return module;
    });
  const stage = await import("./drawn-graph.ts");
  const { flushSync } = await import("svelte");
  return {
    ...stage,
    flushSync,
    /** The layouts whose modules have been asked for */
    asked: (): Fetched[] => [...asked].sort(),
    /** How often its module has been asked for */
    requests: (name: Fetched): number => requests.get(name) ?? 0,
    hold(name: Fetched): void {
      gates.set(name, new Promise((open) => opens.set(name, open)));
    },
    /**
     * Every request for it fails, until it is mended. With `times` the request after so many succeeds, so that code
     * that asks again by itself for ever comes to an end
     */
    fail(name: Fetched, times = Infinity): void {
      failing.set(name, times);
    },
    mend(name: Fetched): void {
      failing.delete(name);
    },
    /** A module that is held arrives, and what waited for it is done */
    async arrive(name: Fetched): Promise<void> {
      opens.get(name)!();
      await ticks();
      await loaded.get(name);
      await ticks();
      flushSync();
    },
  };
}
