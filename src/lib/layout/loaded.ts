// The layouts, and what boxes need, which are loaded when a graph first needs one, and then are there for every graph of
// the page. Whatever is always loaded takes them from here, and from their own modules no more than types.
import type { ResolvedLayout } from "../types.ts";

interface Modules {
  readonly force: typeof import("./force-seen.js");
  readonly hierarchy: typeof import("./hierarchy.js");
  readonly radial: typeof import("./radial.js");
  readonly boxes: typeof import("../box/sizer.js");
}

export type Part = keyof Modules;

const FETCH: { readonly [P in Part]: () => Promise<Modules[P]> } = {
  force: () => import("./force-seen.js"),
  hierarchy: () => import("./hierarchy.js"),
  radial: () => import("./radial.js"),
  boxes: () => import("../box/sizer.js"),
};

const found: { -readonly [P in Part]?: Modules[P] } = {};
const coming = new Map<Part, Promise<void>>();

const isPart = (name: ResolvedLayout | "boxes"): name is Part =>
  Object.hasOwn(FETCH, name);

/** What is yet to be loaded before this layout can be drawn */
export const lacking = (name: ResolvedLayout | "boxes"): Part | undefined =>
  isPart(name) && !found[name] ? name : undefined;

async function request<P extends Part>(name: P): Promise<void> {
  try {
    found[name] = await FETCH[name]();
  } finally {
    // One that failed is asked for again the next time
    coming.delete(name);
  }
}

/** Loads what this layout needs: with one request, however many wait for it */
export function fetched(name: ResolvedLayout | "boxes"): Promise<void> {
  const part = lacking(name);
  if (!part) return Promise.resolve();
  const one = coming.get(part) ?? request(part);
  coming.set(part, one);
  return one;
}

/** Of a layout that lacks nothing */
export const loaded = <P extends Part>(name: P): Modules[P] => found[name]!;
