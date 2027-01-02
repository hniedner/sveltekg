// The drawing library as the package has it: what nodes and edges are drawn with, and its settings. The library itself is
// handed over (sigma-parts.ts).
import type Sigma from "sigma";
import { noWiderThanDots } from "./arrow-head.js";
import { BOX } from "./box/shape.js";
import { lining, withDashes } from "./dashes.js";
import { stylesWith, type Singles } from "./drawn-styles.js";
import type { DrawnGraph } from "./graph.ts";
import { labelsLater } from "./label-programs.js";
import { CLOSEST, FURTHEST } from "./legible.js";
import { OCTAGON } from "./octagon.js";
import { pathOne } from "./path-one.js";
import { beginAll, readExactly } from "./programs.js";
import { giveReach } from "./reach.js";
import { PADDING } from "./room.js";

export type Library = typeof import("./sigma-parts.js");

// Those that every drawing begins with
export const primitivesOf = ({
  sdfCircle,
  sdfDiamond,
  sdfRectangle,
  sdfSquare,
  sdfTriangle,
  layerBorder,
  layerFill,
  extremityArrow,
}: Library) =>
  ({
    nodes: {
      shapes: [
        sdfCircle(),
        sdfSquare(),
        sdfDiamond(),
        sdfTriangle(),
        sdfRectangle({ aspectRatio: 1.5, cornerRadius: 0.2 }),
        OCTAGON,
        BOX,
      ],
      variables: {
        borderColor: { type: "color", default: "#000000" },
        borderWidth: { type: "number", default: 0 },
        ...BOX.variables,
      },
      // The fill apart from the border: a border of no width would leave nothing drawn
      layers: [
        layerFill(),
        layerBorder({
          borders: [
            {
              size: { attribute: "borderWidth" },
              color: { attribute: "borderColor" },
              mode: "relative",
            },
            { size: 0, color: "#00000000", fill: true },
          ],
        }),
      ],
    },
    edges: {
      paths: [pathOne()],
      extremities: [noWiderThanDots(extremityArrow())],
    },
  }) as const;
type Primitives = ReturnType<typeof primitivesOf>;

export const primitivesFor = (
  primitives: Primitives,
  isDashed: boolean,
): Primitives => ({
  ...primitives,
  edges: withDashes(primitives.edges, isDashed),
});

// Sigma, which has the programs that it needs begun with its context. In its own order: it numbers the shapes of nodes as it
// comes to them, and the programs of the edges have those numbers
function begun<Made>(
  library: Library,
  { nodes, edges }: Primitives,
  make: (Ahead: typeof Sigma) => Made,
): Made {
  const { Program, generateNodeProgram, generateEdgeProgram } = library;
  let end = () => {};
  class Ahead extends library.Sigma {
    override createWebGLContext(
      ...asks: Parameters<Sigma["createWebGLContext"]>
    ) {
      const gl = super.createWebGLContext(...asks);
      readExactly(gl);
      end = beginAll(gl, (it) => {
        generateNodeProgram(it, null, this, nodes, true);
        generateEdgeProgram(it, null, this, edges, true, nodes);
      });
      return gl;
    }
  }
  try {
    return labelsLater(Program.prototype, () => make(Ahead as typeof Sigma));
  } finally {
    end();
  }
}

interface Inner {
  readonly internals: { readonly nodeStyleAnalysis: { dependency: string } };
  readonly edgeStyleAnalysis: { dependency: string };
}

// Sigma takes for granted that a style that is a function reads the state of the whole graph, and asks for all of them
// again whenever that changes, as at each turn of the wheel and each hovered node. Ours read the item's own state alone
function ofItems<Made>(sigma: Made): Made {
  const inner = sigma as unknown as Inner;
  inner.internals.nodeStyleAnalysis.dependency = "item-state";
  inner.edgeStyleAnalysis.dependency = "item-state";
  return sigma;
}

export const newSigma = (
  library: Library,
  graph: DrawnGraph,
  container: HTMLElement,
  share: (ratio?: number) => number,
  size: Singles["size"],
  cursor: () => string,
  primitives: Primitives,
) => {
  const sigma = begun(library, primitives, (Ahead) =>
    ofItems(
      new Ahead(graph, container, {
        settings: {
          // A container that is hidden or not laid out yet has no size; an observer follows it
          allowInvalidContainer: true,
          // Sizes are pixels and do not depend on the layout's scale
          itemSizesReference: "screen",
          zoomToSizeRatioFunction: (ratio) => 1 / share(ratio),
          minNodeSize: 0,
          // Pointer decides what is a tap: sigma measures in the drawing, which may have moved under the finger
          tapMoveTolerance: Infinity,
          stagePadding: PADDING,
          // Of which sigma draws half
          minEdgeThickness: 1,
          enableEdgeEvents: true,
          // Two fingers never move without turning, and labels that have room side by side have none when the graph is turned
          enableCameraRotation: false,
          // With the secondary button, which would also keep the browser's menu away
          enableCameraMouseRotation: false,
          // The package writes them itself (labels.ts)
          renderLabels: false,
          renderEdgeLabels: false,
          // For the wheel and fingers too
          minCameraRatio: CLOSEST,
          maxCameraRatio: FURTHEST,
          // Dragged nodes are moved in `put`
          getNodeDragPosition: () => ({ x: 0, y: 0 }),
          setNodeDragPosition: () => undefined,
        },
        primitives,
        styles: stylesWith(size, cursor),
        customNodeState: {
          ...{ selected: false, spotlit: false },
          ...{ muted: false, pointed: false },
        },
        customEdgeState: { muted: false, selected: false, pointed: false },
      }),
    ),
  );
  // Where lines are pressed they have that cursor
  giveReach(sigma, () => cursor() === "pointer");
  return sigma;
};
export type Drawn = ReturnType<typeof newSigma>;

export const liningOf = (
  { generateEdgeProgram }: Library,
  sigma: Drawn,
  { nodes, edges }: Primitives,
  isDashed: boolean,
) =>
  lining(
    sigma,
    edges,
    (...how) => generateEdgeProgram(...how, true, nodes),
    isDashed,
  );
