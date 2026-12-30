// How the tests ask for the kind of each edge's line, and for what the drawing library's programs for edges are made
// of. How both are handed on is the code's: only this file knows.
import type { Styles } from "../src/lib/style.ts";
import type { FakeSigma } from "./fake-sigma.ts";

/** The kind of each edge's line in the look that the drawing is handed, in the order of the data */
export const kindsOf = (styled: Styles): unknown[] =>
  styled.edges.map((edge) => (edge as { readonly line?: unknown }).line);

type Named = readonly { readonly name?: string }[];
interface Parts {
  readonly paths?: Named;
  readonly extremities?: Named;
  readonly layers?: Named;
  readonly variables?: object;
}

/** What the programs for edges of one drawing of the library are made of */
export function edgeProgramsOf(sigma: FakeSigma) {
  const { edges } = sigma.internals.primitives as { readonly edges: Parts };
  const names = (parts: Named = []) => parts.map(({ name }) => name);
  return {
    paths: names(edges.paths),
    extremities: names(edges.extremities),
    layers: names(edges.layers),
    variables: Object.keys(edges.variables ?? {}),
  };
}

/** As they are without any dashed or dotted line */
export const SOLID_PROGRAMS = {
  paths: ["one"],
  extremities: ["arrow"],
  layers: [],
  variables: [],
};
