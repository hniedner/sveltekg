// The drawing library, all that is used of it and nothing of the package's own: so it is a file of its own in an
// application's build, which shares no module with others. With the package's own code in it that file would come near the
// 500 kB from which Vite warns, and sigma cannot be imported outside a browser: GraphView loads this module when it is in
// one (docs/decisions/002-graph-stack.md).
export { layerBorder } from "@sigma/node-border";
export { default as Sigma } from "sigma";
export { generateEdgeProgram, generateNodeProgram } from "sigma/primitives";
export {
  Program,
  extremityArrow,
  layerFill,
  sdfCircle,
  sdfDiamond,
  sdfRectangle,
  sdfSquare,
  sdfTriangle,
} from "sigma/rendering";
