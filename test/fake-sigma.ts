// The drawing library's class as far as src/lib/drawing.ts uses it. It scales and limits as sigma does
// (test/view-stage.ts); its camera glides only where a test has it arrive.
import type { CameraState } from "sigma/types";
import type { DrawnGraph } from "../src/lib/graph.ts";
import type { Place } from "../src/lib/layout/place.ts";

type State = CameraState;
type Heard = (event?: unknown) => void;
type Box = { x: [number, number]; y: [number, number] };
interface Seen {
  readonly cameraState: State;
}
interface Settings {
  minCameraRatio: number;
  maxCameraRatio: number;
  stagePadding: number;
}

function emitter() {
  const heard = new Map<string, Heard[]>();
  const of = (name: string) => heard.get(name) ?? [];
  return {
    on: (name: string, listener: Heard) =>
      void heard.set(name, [...of(name), listener]),
    prependListener: (name: string, listener: Heard) =>
      void heard.set(name, [listener, ...of(name)]),
    off: (name: string, listener: Heard) =>
      void heard.set(
        name,
        of(name).filter((one) => one !== listener),
      ),
    emit: (name: string, event?: unknown) =>
      of(name).forEach((listener) => listener(event)),
    handleUp: () => undefined,
  };
}

const ends = (all: readonly number[]): [number, number] => [
  Math.min(0, ...all),
  Math.max(0, ...all),
];

export class FakeSigma {
  state: State = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
  previous: State = this.state;
  /** Where a glide of the camera goes */
  target: State | undefined;
  glides = 0;
  box: Box | null = null;
  graph: DrawnGraph;
  readonly container: HTMLElement;
  readonly settings: Settings;
  /** By which it works out what it draws of each node and edge */
  readonly styles: unknown;
  /** As the library keeps the parts that its programs are made of, by which it makes them again */
  readonly internals: {
    primitives: unknown;
    nodeStyleAnalysis: { dependency: string };
  };
  readonly edgeStyleAnalysis = { dependency: "graph-state" };
  /** Whether it has been ended */
  isKilled = false;
  /** Each program for its edges that it was given in place of another, and whether one of them was ended */
  readonly exchanged: { isKilled: boolean }[] = [];
  /** Which parts of the first programs for its edges were ended */
  readonly ended: string[] = [];
  readonly pickingFrameBuffer = null;
  /** Whether the browser has taken the drawing away */
  isLost = false;
  edgeFramePass = { kill: () => void this.ended.push("frame pass") };
  #edgeProgram: { kill(): void } = {
    kill: () => void this.ended.push("program"),
  };
  // Its layer, by which it asks where the drawing is
  readonly mouse = {
    ...emitter(),
    container: document.createElement("div"),
  };
  readonly touch = emitter();
  readonly events = emitter();
  readonly cameraEvents = emitter();
  readonly states = new Map<string, object>();
  readonly on = this.events.on;
  readonly off = this.events.off;

  constructor(
    graph: DrawnGraph,
    container: HTMLElement,
    options: {
      readonly settings: Settings;
      readonly styles?: unknown;
      readonly primitives?: unknown;
    },
  ) {
    this.graph = graph;
    this.container = container;
    container.append(this.mouse.container);
    this.settings = { ...options.settings };
    this.styles = options.styles;
    this.internals = {
      primitives: options.primitives,
      nodeStyleAnalysis: { dependency: "graph-state" },
    };
  }

  get edgeProgram() {
    return this.#edgeProgram;
  }
  set edgeProgram(program: { kill(): void }) {
    const noted = { isKilled: false };
    this.exchanged.push(noted);
    this.#edgeProgram = { kill: () => void (noted.isKilled = true) };
    void program;
  }

  /** One that takes all it is told, and makes programs of anything */
  getWebGLContext = (): unknown =>
    new Proxy(
      { isContextLost: () => this.isLost },
      {
        get: (own, name): unknown => Reflect.get(own, name) ?? (() => ({})),
      },
    );

  set(to: Partial<State>): void {
    const next = { ...this.state, ...to };
    const { minCameraRatio: least, maxCameraRatio: most } = this.settings;
    next.ratio = Math.min(most, Math.max(least, next.ratio));
    this.previous = this.state;
    this.state = next;
    this.cameraEvents.emit("updated", next);
  }

  getCamera() {
    const state = () => this.state;
    return {
      get x() {
        return state().x;
      },
      get y() {
        return state().y;
      },
      get ratio() {
        return state().ratio;
      },
      getState: () => ({ ...this.state }),
      getPreviousState: () => ({ ...this.previous }),
      isAnimating: () => this.target !== undefined,
      setState: (to: Partial<State>) => this.set(to),
      animate: (to: Partial<State>) => {
        this.glides += 1;
        this.target = { ...this.state, ...to };
      },
      cancelAnimation: () => {
        this.target = undefined;
      },
      on: this.cameraEvents.on,
    };
  }

  // A container without a size has a pixel, as in sigma where that is allowed
  getDimensions() {
    const { clientWidth, clientHeight } = this.container;
    return { width: clientWidth || 1, height: clientHeight || 1 };
  }

  #box(): Box {
    if (this.box) return this.box;
    const nodes = this.graph.mapNodes((_, { x, y }) => ({ x, y }));
    return {
      x: ends(nodes.map(({ x }) => x)),
      y: ends(nodes.map(({ y }) => y)),
    };
  }

  #scales() {
    const { x, y } = this.#box();
    const [w, h] = [x[1] - x[0] || 1, y[1] - y[0] || 1];
    const long = Math.max(w, h);
    const { width, height } = this.getDimensions();
    const inner =
      1 - (2 * this.settings.stagePadding) / Math.min(width, height);
    const pixels = Math.min(
      (inner * width) / (w / long),
      (inner * height) / (h / long),
    );
    const middle = { x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2 };
    return { long, pixels, middle, width, height };
  }

  graphToFramedGraph({ x, y }: Place): Place {
    const { long, middle } = this.#scales();
    return { x: 0.5 + (x - middle.x) / long, y: 0.5 + (y - middle.y) / long };
  }
  framedGraphToViewport({ x, y }: Place, seen?: Seen): Place {
    const from = seen?.cameraState ?? this.state;
    const { pixels, width, height } = this.#scales();
    return {
      x: width / 2 + ((x - from.x) * pixels) / from.ratio,
      y: height / 2 - ((y - from.y) * pixels) / from.ratio,
    };
  }
  viewportToFramedGraph({ x, y }: Place, seen?: Seen): Place {
    const from = seen?.cameraState ?? this.state;
    const { pixels, width, height } = this.#scales();
    return {
      x: from.x + ((x - width / 2) * from.ratio) / pixels,
      y: from.y - ((y - height / 2) * from.ratio) / pixels,
    };
  }
  graphToViewport(place: Place): Place {
    return this.framedGraphToViewport(this.graphToFramedGraph(place));
  }
  viewportToGraph(spot: Place): Place {
    const { x, y } = this.viewportToFramedGraph(spot);
    const { long, middle } = this.#scales();
    return { x: middle.x + (x - 0.5) * long, y: middle.y + (y - 0.5) * long };
  }

  getCustomBBox = () => this.box;
  setCustomBBox(box: Box | null): void {
    this.box = box;
  }
  getGraph = () => this.graph;
  setGraph(graph: DrawnGraph): void {
    this.graph = graph;
    this.events.emit("afterRender");
  }
  refresh(): this {
    this.events.emit("afterRender");
    return this;
  }
  scheduleRender = () => this;
  scheduleRefresh = () => this;
  resize = () => this;
  setSetting(key: keyof Settings, value: number): void {
    this.settings[key] = value;
    this.set({});
  }
  setSettings(settings: object): void {
    Object.assign(this.settings, settings);
  }
  getContainer = () => this.container;
  createCanvas(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    this.container.append(canvas);
    return canvas;
  }
  getMouseCaptor = () => this.mouse;
  getTouchCaptor = () => this.touch;
  getNodeState(key: string) {
    return {
      ...{ isHovered: false, pointed: false, selected: false },
      ...{ spotlit: false, muted: false },
      ...this.states.get(key),
    };
  }
  setNodeState(key: string, state: object): void {
    this.states.set(key, { ...this.states.get(key), ...state });
  }
  // As of a node: a state that was set stays, and is what a line is drawn by
  getEdgeState = (key?: string): { isHovered: boolean; muted: boolean } => ({
    ...{ isHovered: false, muted: false },
    ...this.states.get(`edge ${key}`),
  });
  setEdgeState = (key: string, state: object): void => {
    const of = `edge ${key}`;
    this.states.set(of, { ...this.states.get(of), ...state });
  };
  kill(): void {
    this.isKilled = true;
    this.events.emit("kill");
  }
}
