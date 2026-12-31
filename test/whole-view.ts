// A graph as the drawing has it in a view, without the drawing library: the layout's places, the view that shows it
// whole, the sizes of its nodes and the plan of its names, put together as src/lib/drawing.ts does it. A character is as
// wide as it is in an ordinary font on the average: what real fonts do is for the browser specs.
import type { GraphData } from "../src/lib/data.ts";
import { pointsOf } from "../src/lib/edge-line.ts";
import { Keys, toGraph } from "../src/lib/graph.ts";
import { labels } from "../src/lib/labels.ts";
import { lettersOf, radiusIn } from "../src/lib/legible.ts";
import { namingOf } from "../src/lib/layout/naming.ts";
import { boxOf, type Place, type Places } from "../src/lib/layout/place.ts";
import { Positions } from "../src/lib/layout/positions.ts";
import type { Cover } from "../src/lib/names/choice.ts";
import { Chooser } from "../src/lib/names/chooser.ts";
import { offOf, type Text } from "../src/lib/names/spots.ts";
import { shorten, WIDEST } from "../src/lib/label-text.ts";
import { middleOf, PADDING, zoomOf } from "../src/lib/room.ts";
import { resolveStyles } from "../src/lib/style.ts";
import type { GraphLayout, LayoutOptions } from "../src/lib/types.ts";
import { view } from "../src/lib/view.ts";
import { recorder, wayOf, type Ink } from "./label-stage.ts";

const FONT = 14;
const LINE = 1.2 * FONT;
const CHARACTER = 0.55;
const width = (text: string) => CHARACTER * FONT * text.length;

interface Screen {
  readonly width: number;
  readonly height: number;
}

export interface Asked {
  readonly view: Screen;
  readonly layout?: GraphLayout;
  readonly options?: LayoutOptions;
  readonly covers?: readonly Cover[];
  /**
   * With a way of labels the names are written by the drawing's own writer, on a canvas that records, and are read by
   * `drawn()`: it needs `withFonts()`
   */
  readonly way?: "off" | "plain" | "pills";
  /** The states of nodes, by their ids */
  readonly states?: Readonly<Record<string, Partial<typeof PLAIN>>>;
}

export interface Dot extends Place {
  readonly id: string;
  readonly r: number;
}

/** A name as it is written: the box around its lines, from the top left of the view */
export interface Written extends Screen, Place {
  readonly id: string;
  readonly label: string;
  readonly lines: readonly string[];
  readonly side: string;
}

/** Where the nodes stand once the layout has come to rest */
export function placesOf(data: GraphData, { view: screen, ...asked }: Asked) {
  const positions = new Positions();
  const letters = lettersOf(data.nodes.length, screen, FONT);
  positions.seen = () => ({ width, line: LINE, view: screen, letters });
  const { layout = "auto", options = {} } = asked;
  positions.update(data, layout, options);
  while (positions.run) {
    positions.run.step();
    positions.follow();
  }
  return positions;
}

const text = (screen: Screen): Text => ({
  width,
  height: LINE,
  cut: (of, most) => shorten(of, width, most),
  most: Math.min(WIDEST, Math.max(110, 0.32 * screen.width)),
});

// The camera and the box of the drawing library: the whole box is seen at a ratio of 1, closer at less
function camera(screen: Screen, places: Places) {
  let box = boxOf(places);
  const state = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
  const scale = () => zoomOf(box, screen) / state.ratio;
  const long = () => Math.max(box.x[1] - box.x[0], box.y[1] - box.y[0]) || 1;
  const toScreen = ({ x, y }: Place) => {
    const middle = middleOf(box)!;
    return {
      x: screen.width / 2 + (x - middle.x) * scale(),
      y: screen.height / 2 - (y - middle.y) * scale(),
    };
  };
  const framed = ({ x, y }: Place) => ({
    x: 0.5 + (x - middleOf(box)!.x) / long(),
    y: 0.5 + (y - middleOf(box)!.y) / long(),
  });
  const unframed = ({ x, y }: Place) => ({
    x: middleOf(box)!.x + (x - 0.5) * long(),
    y: middleOf(box)!.y + (y - 0.5) * long(),
  });
  return {
    state,
    scale,
    toScreen,
    framed,
    fromFramed: (place: Place) => toScreen(unframed(place)),
    box: () => box,
    setBox: (to: typeof box | null) => void (box = to ?? boxOf(places)),
  };
}

// The writer of the drawing's labels, on a canvas of its own
function writerOn(parts: Omit<Parameters<typeof labels>[1], "element">) {
  const element = document.createElement("div");
  element.style.font = `${FONT}px sans-serif`;
  element.style.color = "rgb(1, 2, 3)";
  element.style.backgroundColor = "rgb(250, 251, 252)";
  const canvas = document.createElement("canvas");
  element.append(canvas);
  document.body.append(element);
  const { drawn } = recorder(canvas, CHARACTER);
  return { ...labels(canvas, { ...parts, element }), drawn };
}

export function wholeView(data: GraphData, asked: Asked) {
  const { covers = [], way, states = {} } = asked;
  // Its sides are another's once `resize` has been called
  const screen = { ...asked.view };
  const positions = placesOf(data, asked);
  const places = new Map(positions.follow());
  const { drawn, runOf, active } = positions;
  const keys = new Keys();
  const styles = resolveStyles(data, {});
  const graph = toGraph(data, styles, places, keys, {
    // Every built-in layout says how its edges run
    runOf: runOf ?? (() => ({})),
    sight: { ground: "light", share: 1 },
  });
  const seeing = camera(screen, places);
  let least = 1;
  const sigma = {
    getGraph: () => graph,
    getDimensions: () => screen,
    graphToViewport: seeing.toScreen,
    graphToFramedGraph: seeing.framed,
    framedGraphToViewport: seeing.fromFramed,
    viewportToFramedGraph: (place: Place) => place,
    getCustomBBox: seeing.box,
    setCustomBBox: seeing.setBox,
    refresh: () => undefined,
    setSetting: (_: string, ratio: number) => void (least = ratio),
    getNodeState: (key: string) => ({
      ...PLAIN,
      ...states[graph.getNodeAttribute(key, "node").id],
    }),
    getEdgeState: () => ({ isHovered: false, muted: false }),
    getCamera: () => ({
      get ratio() {
        return seeing.state.ratio;
      },
      getState: () => ({ ...seeing.state }),
      getPreviousState: () => ({ ...seeing.state }),
      isAnimating: () => false,
      cancelAnimation: () => undefined,
      animate: () => undefined,
      setState: (to: object) => Object.assign(seeing.state, to),
    }),
  };
  const it = view(sigma, keys, (whole, again) =>
    (writer ?? names).ends(whole, again !== undefined),
  );
  const font = () => lettersOf(graph.order, screen, FONT);
  const names = new Chooser(
    {
      sigma,
      share: it.share,
      letters: font,
      middle: () => middleOf(seeing.box()),
      covers: () => covers,
    },
    () => text(screen),
  );
  let redraws = 0;
  const writer =
    way &&
    writerOn({
      sigma,
      share: it.share,
      middle: () => middleOf(seeing.box()),
      covers: () => covers,
      redraw: () => void (redraws += 1),
    });
  if (writer) wayOf(writer, way);
  const apart = drawn?.apart;
  const inPixels = active !== undefined;
  it.measure(10, graph, apart ?? null, inPixels);
  (writer ?? names).moved({
    ...{ arrived: true, anew: true, inPixels, apart: apart ?? null },
    naming: namingOf(data, drawn),
  });
  it.fit(places);
  const whole = seeing.scale();
  const radius = (key: string) => radiusIn(sigma, key, it.share());
  // As the view is `closer` times as close as whole
  const at = <Seen>(closer: number, look: () => Seen): Seen => {
    seeing.state.ratio = 1 / closer;
    const seen = look();
    seeing.state.ratio = 1;
    return seen;
  };
  const dots = (closer = 1): Dot[] =>
    at(closer, () =>
      graph.mapNodes((key, node) => ({
        id: node.node.id,
        r: radius(key),
        ...seeing.toScreen(node),
      })),
    );
  // The names that show where the view is `closer` times as close as whole, with `at` in its middle
  const namesIn = (): Written[] => {
    const zoom = seeing.scale();
    names.refresh(zoom, true);
    const letters = names.letters;
    const written = graph.mapNodes((key, node) => {
      const kept = names.placed.get(key);
      const spot = [kept?.spot, kept?.spot.short].find(
        (one) => one && names.shows(one, zoom),
      );
      if (!spot) return [];
      const at = seeing.toScreen(node);
      const { dx, dy } = offOf(spot, it.share() / letters);
      const [w, h] = [letters * spot.w, letters * spot.h];
      return {
        id: node.node.id,
        label: node.label,
        lines: spot.lines,
        side: spot.side,
        x: at.x + letters * dx - w / 2,
        y: at.y - letters * dy - h / 2,
        width: w,
        height: h,
      };
    });
    return written.flat();
  };
  const namesAt = (closer = 1) => at(closer, namesIn);
  // Each edge as the points that it is drawn through
  const linesIn = () =>
    graph.mapEdges((_, edge, ...ends) => {
      const [source, target] = ends;
      const [from, to] = [source, target].map((key) =>
        graph.getNodeAttributes(key),
      );
      const points = pointsOf(from, to, edge);
      const through: Place[] = [];
      for (let i = 0; i < points.length; i += 2)
        through.push(seeing.toScreen({ x: points[i], y: points[i + 1] }));
      return {
        source: from.node.id,
        target: to.node.id,
        // As it is drawn: no line is thinner than a pixel, and heads go by that too
        width: Math.max(1, edge.width * it.share()),
        through,
      };
    });
  const lines = (closer = 1) => at(closer, linesIn);
  return {
    places,
    layout: active,
    drawn,
    /** Pixels to one unit of the layout where the whole graph is seen */
    scale: whole,
    /** How much closer the view may come */
    closest: () => 1 / least,
    dots,
    names: namesAt,
    /** What the writer of the labels has drawn where the whole graph is seen, in pixels of the view */
    drawnLabels: (): Ink[] => {
      writer!.draw();
      return writer!.drawn();
    },
    /** The writer is told that other parts lie over the drawing. Answers how often it asks to be drawn again for that */
    covered: () => {
      const before = redraws;
      writer!.covered();
      return redraws - before;
    },
    /** The names are asked for anew, though nothing has changed */
    choose: () => names.changed(),
    /** They are chosen anew, as for another font: those that stood keep their places if they can */
    otherFont: () => names.forget(),
    lines,
    padding: PADDING,
    /**
     * The view gets another size, as src/lib/follow-size.ts has it: it is drawn in it, and once more when the size is at
     * rest. `moved`: the user has moved the view, and the graph is not fitted into another
     * size then. `passing`: the size does not stay
     */
    resize(this: void, to: Screen, how?: "moved" | "passing"): void {
      const draw = () =>
        writer ? writer.draw() : void names.refresh(seeing.scale(), true);
      Object.assign(screen, to);
      draw();
      if (how === "passing") return;
      const fit = () => (how === "moved" ? undefined : it.resized());
      if (writer) writer.rest(fit);
      else {
        names.rest();
        fit();
      }
      draw();
    },
  };
}

const PLAIN = {
  pointed: false,
  spotlit: false,
  selected: false,
  muted: false,
};
