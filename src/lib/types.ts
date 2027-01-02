/**
 * A node of the graph. `type` selects its style and its legend entry; `data` is the application's own. An application may
 * pass nodes of a type of its own that has these fields: every callback hands them back as that type.
 */
export interface GraphNode {
  /** Names the node; no other has it */
  readonly id: string;
  /** Its text in the drawing, for its button and in the graph as text */
  readonly label: string;
  /** Selects its style and its legend entry. The words for it are in `typeLabels` */
  readonly type?: string | undefined;
  /** The application's own; the component reads the columns that a rule or a `box` of `graphStyle` names, and no other */
  readonly data?: unknown;
}

/** A directed edge between two nodes, named by their ids. `type` selects its style. */
export interface GraphEdge {
  /**
   * Names the line, as for `selectedEdges` and `pointedEdge`: two edges that differ in their id alone are two lines. A
   * text of less than 16,384 letters
   */
  readonly id?: string | undefined;
  /** The `id` of the node it comes from */
  readonly source: string;
  /** The `id` of the node it leads to */
  readonly target: string;
  /** Its text; the graph as text names the relation by it, or without one by the words for its `type` in `typeLabels` */
  readonly label?: string | undefined;
  /** Selects its style and its legend entry, and what `hierarchy` ranks along */
  readonly type?: string | undefined;
  /** The application's own; the component reads the columns that a rule or a `box` of `graphStyle` names, and no other */
  readonly data?: unknown;
}

/**
 * The component's own words. An application replaces any of them, for example to translate them. The English ones, and those
 * of the other parts, are in `dist/messages.js` of the package
 */
export interface GraphViewMessages {
  /** In place of a graph without nodes. This and the next six are told by a screen reader when they come */
  readonly empty: string;
  /** In place of a graph of which `hidden`, `showNode` or `showEdge` does not say what is to be hidden */
  readonly refused: string;
  /** In place of the drawing in a browser without WebGL2 */
  readonly unsupported: string;
  /**
   * Over the drawing in a browser that has WebGL2 only without a graphics card: no layout settles in view, and buttons,
   * keys and methods move the view at once
   */
  readonly slow: string;
  /** In place of a drawing that could not be loaded or started */
  readonly failed: string;
  /** Over a drawing the browser has taken away, as it does when a page holds too many; it may come back */
  readonly lost: string;
  /** In place of a graph whose layout takes a while, for users who prefer reduced motion or have no graphics card */
  readonly arranging: string;
  /** The name of the group of buttons over the drawing, and theirs */
  readonly controls: string;
  /** The button that brings the view closer */
  readonly zoomIn: string;
  /** The button that takes the view further away */
  readonly zoomOut: string;
  /** The button that shows the whole graph */
  readonly fit: string;
  /** The accessible name of the drawing; `label` is the graph's own */
  readonly drawing: (
    label: string,
    nodeCount: number,
    edgeCount: number,
  ) => string;
  /** Describes the keys that work on the drawing, for assistive technology */
  readonly keys: string;
  /** Follows `keys` where the application listens to `onnodecontextmenu` */
  readonly menuKeys: string;
  /**
   * The name of the button over the current node, and in the text that of a node with its type where not all have the same.
   * `type` is given as `typeLabels` has it. Never answer an empty text: a node's label may be empty
   */
  readonly node: (label: string, type: string | undefined) => string;
  /** The name of `GraphMinimap` */
  readonly overview: string;
  /** In the text, the name of the button for a node's menu, which `onnodecontextmenu` opens */
  readonly actions: (label: string) => string;
  /**
   * In the text, the name of a node that is selected, where it is no button, which says so itself; and that of the node
   * that a chosen edge leads to, where the edge has no button
   */
  readonly selected: (label: string) => string;
  /**
   * In the text, the name of the button for an edge, which `onedgeclick` adds: the whole statement. `relation` is its
   * label, or its type as `typeLabels` has it, if it has one
   */
  readonly edge: (
    source: string,
    relation: string | undefined,
    target: string,
  ) => string;
  /** The summary of the graph as text */
  readonly asText: (nodeCount: number, edgeCount: number) => string;
  /** The button before a long text, which leads past all of its buttons */
  readonly toEnd: string;
  /** The button after a long text, which leads back to its summary, where it can be closed */
  readonly toStart: string;
  /**
   * In the text, before the nodes to which edges with this relation lead: their label, or their type as `typeLabels` has
   * it, if they have one
   */
  readonly leaving: (relation: string | undefined) => string;
  /** As `leaving`, before the nodes from which such edges come */
  readonly arriving: (relation: string | undefined) => string;
}

/** The shape of a node */
export type NodeShape =
  | "circle"
  | "square"
  | "diamond"
  | "triangle"
  | "octagon"
  /** Wider than high, with rounded corners */
  | "rectangle";

/**
 * `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, or `rgb()` or `rgba()` with commas: the drawing is no HTML, so CSS variables,
 * names and other functions mean nothing to it. Or a pair of such colours, of which the one is drawn on a light ground and
 * the other on a dark one, by what the drawing stands on
 */
export type GraphColor =
  | string
  | {
      /** On a light ground */
      readonly light: string;
      /** On a dark one */
      readonly dark: string;
    };

/** How a node is drawn */
export interface NodeStyle {
  /** Its outline */
  readonly shape: NodeShape;
  /** What fills it */
  readonly color: GraphColor;
  /**
   * The radius in pixels, from 0.01 to 200. Where neighbours usually stand closer than 2.5 times the graph's own node style is
   * wide, all nodes, borders and edges are drawn smaller by one factor, down to dots of 2.5 pixels. A graph
   * without boxes that has up to 150 nodes, but more than about 5 in a small or 40 in a large drawing, is drawn at about
   * 60 % while it is seen whole, and at full size a little closer. Nodes that are selected, hovered or in the spotlight stay near their size
   */
  readonly size: number;
  /** The colour of its border, seen where `borderWidth` is more than 0 */
  readonly borderColor: GraphColor;
  /** In pixels from 0.01 to 200, inside the shape; 0 is no border */
  readonly borderWidth: number;
}

/** The kind of an edge's line */
export type LineKind = "solid" | "dashed" | "dotted";

/**
 * The way of an edge's line. `"straight"` is straight, and bends round nothing. `"curved"` is bent to one side. `"horizontal"`
 * leaves a node level at the side that faces the other one and comes to that level, and `"vertical"` does so from above to
 * below or the other way. Where the two nodes leave no room for that between them, these two go over into a straight line
 */
export type LinePath = "straight" | "curved" | "horizontal" | "vertical";

/** How an edge is drawn */
export interface EdgeStyle {
  /** The colour of its line and arrow */
  readonly color: GraphColor;
  /** In pixels from 0.01 to 50 or 0, where there is room, as the `size` of a node */
  readonly width: number;
  /**
   * The way of its line, which goes before that of the layout. Without it an edge runs as its layout has it. A chosen way
   * goes round no node
   */
  readonly path?: LinePath | undefined;
  /**
   * Whether it is bent to one side. `path` goes before it
   * @deprecated Say `path: "curved"`
   */
  readonly curved?: boolean | undefined;
  /** The head of its arrow is whole in each, and a loop is always solid */
  readonly line: LineKind;
}

/** Some of a style's fields. One that is missing or undefined leaves what the next lower style says. */
export type SomeOf<Style> = {
  readonly [Field in keyof Style]?: Style[Field] | undefined;
};

/** What a rule goes by: the name of a column, which is a field of the application's object, or else of its `data` */
interface RuleBy {
  /** The column. A text, a number, a boolean or a BigInt in it counts; anything else leaves the lower style */
  readonly by: string;
  /** The heading of the rule in the legend, in place of the column's name */
  readonly label?: string | undefined;
}

/** A style for each value of a column */
export interface ValueRule<Style> extends RuleBy {
  /** By the value as text: 1 and `"1"` are one, and `true` is `"true"`. A value that is not here leaves the lower style */
  readonly values: Readonly<Record<string, SomeOf<Style>>>;
  /** Not beside `values` */
  readonly domain?: undefined;
  /** Not beside `values` */
  readonly range?: undefined;
}

/** From the numbers of a column, or texts such as `"12"`, `"-0.5"` and `"1e5"`, to a size, a width or a colour */
export interface ScaleRule<Style> extends RuleBy {
  /** The two numbers between which the scale runs. A value beyond them has the look of the nearer one */
  readonly domain: readonly [number, number];
  /** What a field is at the one and at the other. Colours are mixed in between */
  readonly range: {
    readonly [Field in keyof Style]?:
      readonly [Style[Field], Style[Field]] | undefined;
  };
  /** Not beside `domain` */
  readonly values?: undefined;
}

/** How the nodes look by a column of the data: by its values, or on a scale */
export type NodeRule =
  ValueRule<NodeStyle> | ScaleRule<Pick<NodeStyle, "size" | "color">>;

/** How the nodes of a type look as boxes with their names inside. `{}` is enough for one */
export interface NodeBox {
  /** In pixels at 1:1, the padding included: from 40 to 400, 180 by default */
  readonly maxWidth?: number | undefined;
  /**
   * The name stands on so many lines at most, from 1 to 50, and what is over is cut with "…". By default a name of up to
   * 1,000 characters stands whole, on as many lines as it needs. The note does not count
   */
  readonly maxLines?: number | undefined;
  /**
   * A column whose text or number stands on a line of its own under the name, a field of the application's node or else
   * of its `data`. Up to 1,000 characters of it are never cut: the box grows beyond `maxWidth`
   */
  readonly noteBy?: string | undefined;
  /** By default black or white, whichever stands out more on the fill */
  readonly textColor?: GraphColor | undefined;
}

/** The same for edges */
export type EdgeRule =
  ValueRule<EdgeStyle> | ScaleRule<Pick<EdgeStyle, "width" | "color">>;

/**
 * The look of a graph. A type's style goes over the one for all, field by field, and the rules over both, a later one over an earlier. Another look, for a dark page say, is
 * another object.
 */
export interface GraphStyle {
  /** For all nodes */
  readonly node?: SomeOf<NodeStyle> | undefined;
  /**
   * By the `type` of a node. A type alone can also have a `box`: its nodes are then boxes with their names inside, on
   * which `shape` and `size` do nothing. A graph whose data have a node with a box is drawn to scale as a whole
   */
  readonly nodeTypes?:
    | Readonly<
        Record<
          string,
          SomeOf<NodeStyle> & {
            /** Of a type alone: no rule, state or `nodeStyle` has it */
            readonly box?: NodeBox | undefined;
          }
        >
      >
    | undefined;
  /** By the columns of the nodes */
  readonly nodeRules?: readonly NodeRule[] | undefined;
  /** For all edges */
  readonly edge?: SomeOf<EdgeStyle> | undefined;
  /**
   * By the `type` of an edge. A type alone can also have `mark: "struck"`, for a relation that does not hold, whose name
   * must itself say "not": two strokes then cross its lines
   */
  readonly edgeTypes?:
    | Readonly<
        Record<
          string,
          SomeOf<EdgeStyle> & {
            /**
             * The name of a relation that does not hold must itself say "not", as `typeLabels` with
             * `edge: { excludes: "does not have the finding" }`: whoever hears the graph has no more than the name.
             * `"struck"` then shows it to the eye too, by two short slanted strokes across each line of this type,
             * in the drawing, its pictures and the legend. Of a type alone: no rule, state or `edgeStyle` has it
             */
            readonly mark?: "struck" | undefined;
          }
        >
      >
    | undefined;
  /** By the columns of the edges */
  readonly edgeRules?: readonly EdgeRule[] | undefined;
  /** What a state changes, over every other style: muted, then hovered, then selected */
  readonly states?:
    | {
        readonly node?:
          | SomeOf<Record<"hovered" | "selected" | "muted", SomeOf<NodeStyle>>>
          | undefined;
        readonly edge?:
          | SomeOf<
              Record<
                "hovered" | "selected" | "muted",
                SomeOf<Pick<EdgeStyle, "color" | "width">>
              >
            >
          | undefined;
      }
    | undefined;
}

/** Something in the application's data or styles that is not drawn as given */
export type DataIssue<
  Node extends GraphNode = GraphNode,
  Edge extends GraphEdge = GraphEdge,
> =
  /** No object, without an id, or its id, label or type cannot be read or written as text, or its id or type has 16,384 letters or more: it is left out. `nodes` itself where it is no list */
  | { readonly kind: "unusable-node"; readonly node: unknown }
  /** No object, or one of its fields cannot be read or written as text, or its type or label has 16,384 letters or more: it is left out. `edges` itself where it is no list */
  | { readonly kind: "unusable-edge"; readonly edge: unknown }
  /** Its id is taken: the first node with an id is drawn */
  | { readonly kind: "duplicate-node"; readonly node: Node }
  /** Its `id` is no text or number, or has 16,384 letters or more: it is drawn as an edge without one */
  | { readonly kind: "unusable-edge-id"; readonly edge: Edge }
  /** Another edge, not the same once more, had its `id`: both are drawn */
  | { readonly kind: "duplicate-edge-id"; readonly edge: Edge }
  /** One of its nodes is not in the data, as in a part of a larger graph */
  | { readonly kind: "dangling-edge"; readonly edge: Edge }
  /** The application's own layout gave it no usable place: it stands near its neighbours */
  | { readonly kind: "unplaced-node"; readonly node: Node }
  /** The application's own layout threw, rejected or answered no Map: the graph is laid out by `force`, or keeps its last picture where that cannot be loaded */
  | { readonly kind: "failed-layout"; readonly error: unknown }
  /** `showNode` or `showEdge` threw, or answered anything but true, false or nothing, or `hidden` is not two lists of types: nothing of the graph is shown */
  | { readonly kind: "failed-filter"; readonly error: unknown }
  /** `nodeStyle` or `edgeStyle` threw for this node or edge, or a field of its answer did: it has the next lower style */
  | {
      readonly kind: "failed-style";
      /** The one that the function was asked for */
      readonly of: Node | Edge;
      readonly error: unknown;
    }
  /** A colour that cannot be read, a size of 0, under 0.01 or over 200, a width over 50, an unknown shape, or a field that threw, with its error as the value: the next lower style's value is used */
  | {
      readonly kind: "unusable-style";
      /** In the style of a type its place: `nodeTypes.organ.color`. Of a rule its place in the list, from 1 on, and the part of it: `nodeRules 2: domain`. `by` is a column that no node or edge has. It may hold names from the look: show it as text */
      readonly field: string;
      readonly value: unknown;
      /** The node or edge whose callback answered it; without one it is the graph's style */
      readonly of?: Node | Edge | undefined;
    };

/**
 * `auto` is `radial` where one node is joined to more than half of the others, three at least; otherwise `hierarchy`
 * where most edges are of the `hierarchyTypes` or all of them are nearly a tree; else `force`
 */
export type GraphLayout =
  "auto" | "force" | "hierarchy" | "radial" | "concentric" | "grid";

/** Each option is read by the layouts it names, and a change of it moves nothing under the others. */
export interface LayoutOptions {
  /** For `hierarchy`, `radial` and `auto`: the types of the edges that rank. Without it `hierarchy` and `radial` rank along every edge */
  readonly hierarchyTypes?: readonly string[] | undefined;
  /**
   * For `hierarchy`: where an edge leads, from its source to its target. With edges from child to parent `BT`, bottom to
   * top, has the parents on top, and `RL` has them at the left. `auto`, the default, goes by the shape of the view: it is
   * the one of these two in which the whole graph with room for its names is seen larger there, and `RL` where they are
   * alike. With edges from parent to child `TB` and `LR` draw the same pictures.
   */
  readonly direction?: "auto" | "BT" | "TB" | "LR" | "RL" | undefined;
  /**
   * For `radial`: the ids of the nodes in the middle. Unknown ids are left out; without a known one it is the node
   * with the most edges.
   */
  readonly center?: readonly string[] | undefined;
}

/** Where a node stands, in units of the layout's own; `y` grows upwards */
export interface Place {
  readonly x: number;
  readonly y: number;
}

/** How large the nodes are and what there is room for, for a layout of the application's own */
export interface LayoutRoom {
  /**
   * In pixels at 1:1: a box as large as it is drawn, any other node twice its `size`; 0 by 0 for an id that no node has
   */
  readonly sizeOf: (id: string) => {
    /** In pixels at 1:1 */
    readonly width: number;
    /** In pixels at 1:1 */
    readonly height: number;
  };
  /** What the graph can fill when it is seen whole at 1:1 */
  readonly view: {
    /** In pixels */
    readonly width: number;
    /** In pixels */
    readonly height: number;
  };
}

/**
 * A layout of the application's own: answers, or promises, where each node stands. It is given the application's own
 * objects, hidden ones too, `layoutOptions`, and `room`. Keep one function while the layout stays: another one is another
 * layout. With a box in the graph it is asked again when the size of a box or the width of the view changes
 */
export type LayoutFunction<
  Node extends GraphNode = GraphNode,
  Edge extends GraphEdge = GraphEdge,
> = (
  data: { readonly nodes: readonly Node[]; readonly edges: readonly Edge[] },
  options: LayoutOptions,
  room: LayoutRoom,
) => ReadonlyMap<string, Place> | PromiseLike<ReadonlyMap<string, Place>>;

/** A layout of its own, which `auto` is not */
export type ResolvedLayout = Exclude<GraphLayout, "auto">;

/** The words of the part that chooses the layout */
export interface GraphLayoutChooserMessages {
  /** The label of the choice */
  readonly label: string;
  /** Those that are missing keep their own */
  readonly names: SomeOf<Record<GraphLayout, string>>;
  /** The option for `auto` once it is known which layout that is, of that one's name and its own */
  readonly automatic: (name: string, auto: string) => string;
}

/** The words for the types of nodes and edges, by the types; their first 200 letters are used. One without any is called as it is */
export interface GraphTypeLabels {
  /** By the `type` of a node */
  readonly node?: Readonly<Record<string, string>> | undefined;
  /** By the `type` of an edge */
  readonly edge?: Readonly<Record<string, string>> | undefined;
}

/** The types that are not shown: what `hidden` of `GraphView` and of `GraphLegend` takes */
export interface GraphHiddenTypes {
  /** Those of nodes */
  readonly node?: readonly string[] | undefined;
  /** Those of edges */
  readonly edge?: readonly string[] | undefined;
}

/**
 * The look of a graph as plain data, to be stored by `writeLook` and read by `readLook`. Its names are those of the props of
 * `GraphView`. What belongs to the data, as ids and places, is not in it
 */
export interface GraphLook {
  /** One by its name: a function of the application's own is no data */
  readonly layout?: GraphLayout | undefined;
  /** Without `center`, which has ids */
  readonly layoutOptions?: Omit<LayoutOptions, "center"> | undefined;
  /** How the names of the nodes are written */
  readonly labels?: "off" | "plain" | "pills" | undefined;
  /** With at most 50 rules for nodes and 50 for edges */
  readonly graphStyle?: GraphStyle | undefined;
  /** The types that are not shown. A text in which it is unclear is refused */
  readonly hidden?: GraphHiddenTypes | undefined;
  /** The words for the types */
  readonly typeLabels?: GraphTypeLabels | undefined;
  /** Whose the wheel and one finger are */
  readonly gestures?: "drawing" | "shared" | undefined;
  /** Whether the drawing has its buttons, and whether they stand below it */
  readonly controls?: boolean | "below" | undefined;
  /** Whether nodes can be dragged */
  readonly draggable?: boolean | undefined;
}

/** What `readLook` has left out of a look */
export interface LookIssue {
  /** Where it stood, as `graphStyle.nodeTypes.organ.color` or `graphStyle.nodeRules[1].by`. It may hold names from the text: show it as text */
  readonly field: string;
  /** What stood there */
  readonly value: unknown;
}

/** A type in the legend */
export interface GraphLegendEntry {
  /** Whether it is a type of nodes or of edges */
  readonly kind: "node" | "edge";
  /** The type itself, not its text */
  readonly type: string;
}

/** The words of the legend: its name, and that of each list */
export interface GraphLegendMessages {
  /** The accessible name of the legend */
  readonly label: string;
  /** The heading of the node types */
  readonly nodes: string;
  /** The heading of the edge types */
  readonly edges: string;
  /** A type, or a value of a rule, that is an empty text: of a type, what has none */
  readonly blank: string;
  /** What a scale runs between: the two numbers of its `domain` */
  readonly scale: (from: number, to: number) => string;
}

/** The words of the search */
export interface GraphSearchMessages {
  /** The label of the field where nodes alone are searched */
  readonly label: string;
  /** The same where edges are searched too */
  readonly labelWithEdges: string;
  /** The heading of the nodes, where edges are searched too */
  readonly nodes: string;
  /** The heading of the edges */
  readonly edges: string;
  /** Announced: how many of the nodes that match are shown, of how many */
  readonly count: (shown: number, total: number) => string;
  /** The same of the edges, said after it */
  readonly countEdges: (shown: number, total: number) => string;
  /** The last entry of a list that is not complete: how many come with it */
  readonly more: (count: number) => string;
  /** Announced and shown where no node matches */
  readonly none: string;
  /** The same where edges are searched too, and none of both matches */
  readonly noneWithEdges: string;
  /** The switch by which the whole text has to be the query */
  readonly exact: string;
  /** The switch by which capital and small letters, and accents, have to be as typed */
  readonly caseSensitive: string;
}

/** What `toPng` is asked for */
export interface PictureOptions {
  /**
   * The whole graph instead of what is in view. A graph with a box is as large as at 1:1, whatever the size of the
   * drawing, any other as `fit` would show it
   */
  readonly whole?: boolean | undefined;
  /**
   * The picture's pixels to one of the page; 2 if it is not given. The whole of a graph with a box gets fewer where
   * the picture would have more than about 33 million, or more than the browser or the graphics card can make
   */
  readonly scale?: number | undefined;
  /** On the drawing's surface, or with `false` on nothing */
  readonly surface?: boolean | undefined;
}

/** Where a menu opens, in the window's pixels, as `clientX` and `clientY` of an event */
export interface MenuPoint {
  readonly x: number;
  readonly y: number;
}

/** What a menu offers */
export interface GraphMenuItem {
  /** Its text */
  readonly label: string;
  /** It was chosen: called after the menu's `onclose`, with the focus back where it was */
  readonly onselect: () => void;
  /** It is shown, and does nothing */
  readonly disabled?: boolean | undefined;
}
