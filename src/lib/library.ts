// What a graph that is drawn needs in any case, in one file: the library that draws, and what keeps the places of the
// nodes. Each layout is a file of its own (layout/loaded.ts). Of two that are always asked for together a bundler makes
// about six, with a part for each module that both have, and those are 1 kB more compressed (measured)
export { createDrawing } from "./drawing.js";
export { Positions } from "./layout/positions.js";
