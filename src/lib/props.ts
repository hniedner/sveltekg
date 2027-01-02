// What each component takes.
import type { Snippet } from "svelte";
import type { NodeClick } from "./pointer.ts";
import type {
  DataIssue,
  EdgeStyle,
  GraphEdge,
  GraphLayout,
  GraphLayoutChooserMessages,
  GraphLegendEntry,
  GraphHiddenTypes,
  GraphLegendMessages,
  GraphMenuItem,
  GraphNode,
  GraphSearchMessages,
  GraphStyle,
  GraphTypeLabels,
  GraphViewMessages,
  LayoutFunction,
  LayoutOptions,
  MenuPoint,
  NodeStyle,
  ResolvedLayout,
  SomeOf,
} from "./types.ts";

/** What `GraphView` takes. `Node` and `Edge` are the application's own types */
export interface GraphViewProps<
  Node extends GraphNode = GraphNode,
  Edge extends GraphEdge = GraphEdge,
> {
  /** Another array is other data. Keep one while the data stays: an inline `[]` is another on every update */
  nodes: readonly Node[];
  /** As `nodes`. An edge needs both its nodes */
  edges: readonly Edge[];
  /** The accessible name of the graph */
  label: string;
  /**
   * How the nodes are arranged, `auto` by default. The graph is laid out when the layout or an option it reads
   * changes in value, by `relayout()`, and when it is another graph: one that shares no two nodes with the last. When
   * it grows or shrinks, `hierarchy` and `radial` keep their shape around the node that got or lost the most
   * neighbours, which stays; `force` settles from where the nodes are; under `concentric` and `grid` nodes stay, and
   * new ones go near their neighbours. A function is a layout of the application's own, moved as `hierarchy` is when
   * the graph grows. While its first answer is awaited a notice stands in place of the graph
   */
  layout?: GraphLayout | LayoutFunction<Node, Edge> | undefined;
  /** What the layouts read besides the graph */
  layoutOptions?: LayoutOptions | undefined;
  /**
   * `content`: the drawing of a graph with a box is as high as all of it needs at 1:1, and at most `--skg-max-height`, 80 %
   * of the window by default. A graph that needs more begins at its root, or at its top if it has several, at 1:1 or as
   * large as its width allows, and the user moves the view or has the button show the whole. Until the graph is laid out,
   * without a box, and by default the height is `--skg-height`; where that is a percentage it always is
   */
  height?: "content" | undefined;
  /**
   * Hears which layout the nodes stand in, first and whenever it changes: what `auto` stands for, or the one named.
   * Undefined for one of the application's own. Not called where nothing is drawn
   */
  onlayout?: ((resolved: ResolvedLayout | undefined) => void) | undefined;
  /**
   * How the names of the nodes are written over the drawing, `plain` by default. `off`: only those of the hovered node,
   * the one the keyboard is on, the selected ones and the spotlit ones; boxes keep the text in them. `pills`: each on a rounded ground in a tint of its node's colour,
   * which may cover lines where there is no free ground
   */
  labels?: "off" | "plain" | "pills" | undefined;
  /**
   * The look of the graph, for all nodes and edges and by type. As with `nodes`, another object or function is another
   * look, which costs work: keep one while it says the same. This holds for the callbacks that answer for a node or
   * an edge too
   */
  graphStyle?: GraphStyle | undefined;
  /**
   * The words for the types of nodes and edges, as `GraphLegend` takes them; a type without any is called as it is. The
   * button over the current node says its node's, an edge without a `label` shows its own while it is hovered, and the
   * graph as text says both: of a node where not all have the same type. Another object has all drawn again, so keep one
   */
  typeLabels?: GraphTypeLabels | undefined;
  /**
   * A node's own style, over the graph's. What it says must also be in the node's data as text: a style alone does
   * not reach the graph as text, nor a reader who cannot tell the colours apart.
   */
  nodeStyle?: ((node: Node) => SomeOf<NodeStyle> | undefined) | undefined;
  /** An edge's own style, over the graph's, as `nodeStyle` */
  edgeStyle?: ((edge: Edge) => SomeOf<EdgeStyle> | undefined) | undefined;
  /**
   * Hears of what in the data and styles is not drawn as given, once for each data. Without it, development builds
   * warn in the console.
   */
  ondataissue?: ((issue: DataIssue<Node, Edge>) => void) | undefined;
  /** The ids of the nodes drawn as selected. The application owns the selection: a click changes nothing by itself */
  selected?: readonly string[] | undefined;
  /**
   * The id of a node: all but it, its neighbours and the edges among them is muted. Or a list of ids: all but these nodes
   * and the edges among them is muted, as for the way from one node to another. A list of which no node is in the graph,
   * or shown, mutes nothing
   */
  spotlight?: string | readonly string[] | undefined;
  /**
   * The id of a node that looks as if the pointer were over it, for one that is pointed at in another view. It mutes
   * nothing, moves no view and is not told to `onnodepoint`. An id that is unknown or hidden shows nothing
   */
  pointedNode?: string | undefined;
  /**
   * The `id`s of the edges drawn as chosen, over the other lines and with their names, in this order where not all
   * names have room. The application owns the choice: a click changes nothing by itself. An id that is unknown or
   * hidden does nothing
   */
  selectedEdges?: readonly string[] | undefined;
  /**
   * The `id` of an edge whose line looks as if the pointer were over it, with its name. It moves no view and is not told
   * to `onedgepoint`. An id that is unknown or hidden shows nothing
   */
  pointedEdge?: string | undefined;
  /**
   * Hides the nodes it answers false for, with their edges, from the drawing, the text and the counts. A hidden node
   * keeps its place, so hiding moves nothing. It answers `true` or `false` at once: `null` and nothing hide the node too. With
   * any other answer, as a number, a text or a promise, or where it throws, nothing of the graph is shown, but a sentence that
   * says so, and `ondataissue` hears of `failed-filter`. It is for what a user wants to see, and protects
   * nothing: the page has all the data, and `GraphSearch` finds what is in its own `nodes`.
   */
  showNode?: ((node: Node) => boolean) | undefined;
  /** Hides edges, as `showNode` does nodes */
  showEdge?: ((edge: Edge) => boolean) | undefined;
  /**
   * Hides the nodes and the edges of these types, beside `showNode` and `showEdge`: what one of the three hides is hidden. `GraphLegend`
   * takes the same object. Missing or `null`, it hides nothing. Where it is unclear, as with a field of another name, an object of a class, or anything but an
   * array or a `Set` of types, nothing of the graph is shown, and `ondataissue` hears of `failed-filter`. It protects nothing: the page has all the data
   */
  hidden?: GraphHiddenTypes | undefined;
  /** Whether a node can be dragged; it then stays there until the next layout. True by default */
  draggable?: boolean | undefined;
  /**
   * Whose the wheel and one finger are. `drawing`, the default: they zoom and move the view, and over it the page does
   * not scroll. `shared`: they scroll the page, as a pen does; the wheel zooms with Ctrl or Cmd held, two fingers move and zoom the
   * view, and nodes are dragged with the mouse only. Choose `shared` where the view lies in a page that scrolls, above
   * all on a phone: one finger that comes down on the drawing would not get past it. It may change at any time
   */
  gestures?: "drawing" | "shared" | undefined;
  /**
   * The buttons to zoom and to show the whole graph: over the drawing with `true`, the default, or in a line under it, where
   * they cover nothing, with `below`. `false` takes them away
   */
  controls?: boolean | "below" | undefined;
  /** Lies over the drawing, where there can be one: `GraphMinimap`, or elements of the application's own */
  children?: Snippet | undefined;
  /**
   * Called with the application's own node object when its node in the drawing is clicked, for both clicks of a
   * double click too, or its name in the graph as text, which this makes a button
   */
  onnodeclick?: ((node: Node, click: NodeClick) => void) | undefined;
  /** With it a double click on a node does not zoom */
  onnodedblclick?: ((node: Node, click: NodeClick) => void) | undefined;
  /**
   * Asks for a menu of a node: by a secondary click, a long press, the menu key or Shift+F10 on the current node, or its
   * button in the graph as text, which this adds. The browser's own menu then stays away. `GraphMenu` is one for it
   */
  onnodecontextmenu?: ((node: Node, at: MenuPoint) => void) | undefined;
  /** As `onnodecontextmenu`, of an edge: by the pointer alone */
  onedgecontextmenu?: ((edge: Edge, at: MenuPoint) => void) | undefined;
  /** As `onedgecontextmenu`, beside the nodes and edges */
  onbackgroundcontextmenu?: ((at: MenuPoint) => void) | undefined;
  /** A click beside the nodes and edges */
  onbackgroundclick?: (() => void) | undefined;
  /**
   * Hears which node the keys act on: when the focus arrives in the drawing and when it goes to another node, by the
   * keyboard or a press. Also when that node is no longer drawn while the focus is in the drawing: then of the nearest one,
   * to which the focus goes. So it does not always follow what the user does; compare before you write it into a state that
   * comes back to the graph
   */
  oncurrent?: ((node: Node) => void) | undefined;
  /**
   * Hears which node is pointed at by now, or undefined for none, once for each change, for a passing mark in another view:
   * the node that the mouse or a pen has come to or that got the visible focus of the keyboard, whichever was last, and
   * the other one when that ends. A finger does not count, so let nothing depend on it. It also hears of a node without a
   * move of the user: of the one under a pointer that rests once a layout or a move of the view is at its end, and of
   * none when the node goes. So do not move the view from it
   */
  onnodepoint?: ((node: Node | undefined) => void) | undefined;
  /**
   * Called with the application's own edge object when its line in the drawing is clicked, for both clicks of a double
   * click too, or its button in the graph as text, which this adds. A double click on a line zooms
   */
  onedgeclick?: ((edge: Edge, click: NodeClick) => void) | undefined;
  /**
   * Hears which edge's line the mouse or a pen is on, or undefined for none, once for each change, as `onnodepoint`
   * does for nodes: a finger and the keyboard do not count. A node over a line wins. It ends with undefined when the line
   * is gone or hidden. A line that stands for several edges which are alike is told anew once its first one is hidden
   */
  onedgepoint?: ((edge: Edge | undefined) => void) | undefined;
  /** Replaces the component's own words, each on its own */
  messages?: SomeOf<GraphViewMessages> | undefined;
}

/** What `GraphLegend` takes */
export interface GraphLegendProps {
  /** The same as `GraphView` has */
  graphStyle?: GraphStyle | undefined;
  /** What is listed, in this order. By default the types that `graphStyle` has a style for */
  nodeTypes?: readonly string[] | undefined;
  /** As `nodeTypes`, for edges */
  edgeTypes?: readonly string[] | undefined;
  /** The text of a type, which is the type itself where there is none. `GraphView` takes the same */
  typeLabels?: GraphTypeLabels | undefined;
  /** The types that are not shown. The application holds them, and gives them to `GraphView` too */
  hidden?: GraphHiddenTypes | undefined;
  /** With it each entry of a type is a button that shows and hides that type, and those of rules are none; it changes nothing by itself */
  ontoggle?: ((entry: GraphLegendEntry) => void) | undefined;
  /** Replaces the component's own words, each on its own */
  messages?: SomeOf<GraphLegendMessages> | undefined;
}

/** What `GraphLayoutChooser` takes */
export interface GraphLayoutChooserProps {
  /** What is offered, in this order; the current layout belongs to it */
  layouts: readonly GraphLayout[];
  /**
   * The current layout. The application holds it: a choice changes nothing by itself. Undefined where it is none of
   * those that are offered, as one of the application's own
   */
  layout: GraphLayout | undefined;
  /** What `auto` stands for, as `GraphView` reports it by `onlayout` */
  resolved?: ResolvedLayout | undefined;
  /** A layout was chosen: the application passes it on as `layout` */
  onchoose: (layout: GraphLayout) => void;
  /** Replaces the component's own words, each on its own */
  messages?: SomeOf<GraphLayoutChooserMessages> | undefined;
}

/** What `GraphSearch` takes */
export interface GraphSearchProps<
  Node extends GraphNode = GraphNode,
  Edge extends GraphEdge = GraphEdge,
> {
  /** What is searched: usually the array `GraphView` has, without the nodes that its `showNode` hides */
  nodes: readonly Node[];
  /** Hears of the application's own node. What follows, as to select it and to fly to it, is the application's */
  onchoose: (node: Node) => void;
  /**
   * Searched too where `onchooseedge` is given, by their label and by their type in the words of `typeLabels`: usually the
   * array `GraphView` has, without the edges that its `showEdge` hides. An edge is found if both its nodes are in `nodes`
   */
  edges?: readonly Edge[] | undefined;
  /** Hears of the application's own edge. What follows, as to bring its nodes into view, is the application's */
  onchooseedge?: ((edge: Edge) => void) | undefined;
  /** The words for the types of the edges, as `GraphView` takes them */
  typeLabels?: GraphTypeLabels | undefined;
  /** How many matches are shown at first, 10 by default: of nodes and edges together. An entry at the end shows more */
  limit?: number | undefined;
  /**
   * Offers the user two switches, off at first: only what is the query as a whole, and only what has its capital and small
   * letters and accents
   */
  switches?: boolean | undefined;
  /** Replaces the component's own words, each on its own */
  messages?: SomeOf<GraphSearchMessages> | undefined;
}

/** What `GraphMenu` takes */
export interface GraphMenuProps {
  /** Where it opens; undefined while it is closed */
  at: MenuPoint | undefined;
  /** What it offers, in this order */
  items: readonly GraphMenuItem[];
  /** The accessible name of the menu, as the node's it is for */
  label: string;
  /** It is to be closed: by Escape or Tab, a press elsewhere, a scroll, another size of the window, or because an item was chosen. The application holds `at` */
  onclose: () => void;
}
