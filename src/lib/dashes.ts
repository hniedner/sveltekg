// Dashed and dotted lines, and those of which a piece is in common with others. Their programs reckon for each pixel how far along its line it is, which lets a computer without
// a graphics card draw fewer pictures a second. So a drawing has them from its first such line on, and none without one: it
// begins with them, or is given them.
//
// The library takes programs only as it is made. When the browser gives back a drawing that it took away it makes them anew
// from what it keeps in `internals.primitives`, and the same is done here for those of the edges: so the view, the marks and
// all else of the drawing stay. This rests on inner ways of sigma 4.1.4, one version of which package.json names, and
// site/browser/dashes.spec.ts fails where they are others.
import type Sigma from "sigma";
import type { EdgePrimitives, generateEdgeProgram } from "sigma/primitives";
import type { EdgeLayer } from "sigma/rendering";
import type { DrawnEdge } from "./graph.ts";
import { beginAll } from "./programs.js";
import type { EdgeState } from "./state-fields.js";
import { hasParts } from "./parts.js";
import type { Styles } from "./style.ts";
import { COUNTED, KINDS } from "./line-kinds.js";
import { SEGMENTS } from "./path-one.js";

type Told = Pick<DrawnEdge, "line" | "loopRadius" | "shared">;
const ofLine = ({ line, loopRadius }: Told) =>
  KINDS[loopRadius === undefined ? line : "solid"];

// One that is singled out is seen whole in its own look, and a muted one in that of all muted ones
const isPlain = ({ isHovered, pointed, selected, muted }: EdgeState) =>
  ![isHovered, pointed, selected, muted].some(Boolean);
const sharedAt =
  (end: "source" | "target") =>
  ({ shared }: Told, state: EdgeState): number =>
    shared && isPlain(state) ? shared[end] : 0;
const sharedIn =
  (channel: 0 | 1 | 2) =>
  ({ shared }: Told): number =>
    (shared?.color[channel] ?? 0) / 255;

/** What the layer is told of an edge, each a number that its GLSL has by the same name after `v_` */
export const DASHED = {
  dash: (edge: Told) => ofLine(edge).dash,
  gap: (edge: Told) => ofLine(edge).gap,
  sharedSource: sharedAt("source"),
  sharedTarget: sharedAt("target"),
  sharedRed: sharedIn(0),
  sharedGreen: sharedIn(1),
  sharedBlue: sharedIn(2),
};
const NAMES = Object.keys(DASHED);

/**
 * How far along its line a place is, in the kinds of path-one.ts, from one of its ends. `t` runs evenly only along the
 * straight one
 */
export const FAR = `
${/* By Gauss's rule of five points */ ""}
float dashes_bent(float passed, vec2 way) {
  float t = one_passed(passed);
  vec4 at = t * vec4(0.0469100771, 0.2307653450, 0.7692346550, 0.9530899229);
  float middle = one_speed(0.5 * t, way);
  return t * (0.1184634425 * (one_speed(at.x, way) + one_speed(at.w, way))
    + 0.2393143353 * (one_speed(at.y, way) + one_speed(at.z, way)) + 0.2844444444 * middle);
}

${/* From the end where the longer straight part is: edges share it, and so their dashes lie on each other */ ""}
float dashes_ranks(float t, vec2 way) {
  float run = max(abs(way.x), 0.000001);
  float level = one_level(way);
  ${/* Not by where that is: one of several is beside its way */ ""}
  float along = clamp(one_ranks_along(t, way), 0.0, 1.0);
  ${/* Equal parts are not quite so in each pixel */ ""}
  bool isBack = 1.0 - v_rankTo > v_rankFrom + 0.0001;
  float at = isBack ? 1.0 - along : along;
  float before = isBack ? 1.0 - v_rankTo : v_rankFrom;
  float bent = max(v_rankTo - v_rankFrom, 0.000001);
  float p = clamp((at - before) / bent, 0.0, 1.0);
  vec3 q = p * vec3(0.1127017, 0.5, 0.8872983);
  vec3 across = abs(way.y) * mix(6.0 * q * (1.0 - q), vec3(bent), v_rankLean);
  float arc = p * dot(sqrt(vec3(run * run * bent * bent) + across * across), vec3(0.2777778, 0.4444444, 0.2777778));
  return level * (min(at, before) + max(at - before - bent, 0.0)) + arc;
}

float dashes_round(vec2 gone, vec2 way) {
  vec3 parts = one_round_parts(way);
  float up = clamp(abs(gone.y) / max(parts.y, 0.000001), 0.0, 1.0);
  float far = up < 0.001 ? -gone.x : up > 0.999 ? parts.x + parts.y + gone.x + parts.x : parts.x + parts.y * up;
  return parts.x + parts.y + parts.z - far;
}

float dashes_far(float t, vec2 source, vec2 target) {
  vec2 way = target - source;
  if (v_kind < 0.5) return dashes_bent(t, way);
  if (v_kind < 1.5) return dashes_ranks(t, one_turned(way));
  return dashes_round(one_round(t, vec2(0.0), way), way);
}

`;

// The library tells a pixel its t, which runs evenly from one of the line's vertices to the next, as the pixels do. How far
// along the line that is does not where t is stretched: there it is reckoned at both vertices, and is even between them.
// Along ranks that is so in the first two parts and, before a long straight end, where that begins (path-one.ts): elsewhere
// once is enough, which a computer without a graphics card needs. A straight or a bent one is stretched at a wide box. The head of the arrow is whole
const DASHES = `
float dashes_even() {
  float passed = v_zoneT * ${SEGMENTS}.0;
  float each = v_t / max(passed, 0.0001);
  float from = floor(passed);
  vec2 way = one_turned(v_target - v_source);
  float held = max(0.4, v_rankEven) - 0.9 * one_even(one_ranks_parts(way), way).y;
  bool isStretched = v_kind > 1.5 || from < 2.0 || abs((from + 0.5) * each - 0.98 + held) < 0.04;
  if (v_kind < 0.5 ? v_covered < 0.45 : !isStretched) return dashes_far(v_t, v_source, v_target);
  return mix(
    dashes_far(from * each, v_source, v_target),
    dashes_far((from + 1.0) * each, v_source, v_target),
    passed - from
  );
}

${/* Whether a place so far along, by dashes_far, is in the piece that the line has in common with others at one of its ends */ ""}
bool dashes_shared(float far) {
  float whole = path_one_length(v_source, v_target);
  bool isBack = v_kind > 1.5 || (v_kind > 0.5 && 1.0 - v_rankTo > v_rankFrom + 0.0001);
  float gone = isBack ? whole - far : far;
  return gone < v_sharedSource * whole || whole - gone < v_sharedTarget * whole;
}

vec4 layer_dashes(EdgeContext ctx) {
  float seen = 1.0;
  bool isShared = v_sharedSource + v_sharedTarget > 0.0;
  if ((v_dash > 0.0 || isShared) && v_zone < 1.5) {
    float far = dashes_even();
    if (isShared && dashes_shared(far)) return vec4(v_sharedRed, v_sharedGreen, v_sharedBlue, 1.0);
    ${/* The library smooths over half a pixel of the page, on any screen: seen in three browsers. Of a line thinner than a pixel the dots would fall between the pixels */ ""}
    float pixel = 2.0 * ctx.aaWidth;
    float width = clamp(ctx.thickness, pixel, ${COUNTED}.0 * pixel);
    float dash = v_dash * width;
    float at = mod(far, dash + v_gap * width);
    if (v_dash > 0.0) seen = smoothstep(-ctx.aaWidth, ctx.aaWidth, 0.5 * dash - abs(at - 0.5 * dash));
  }
  return vec4(v_color.rgb, v_color.a * seen);
}
`;

// As WebGL calls it
const FLOAT = 5126;

const LAYER: EdgeLayer = {
  name: "dashes",
  glsl: FAR + DASHES,
  uniforms: [],
  attributes: NAMES.map((name) => ({ name, size: 1, type: FLOAT })),
};

/** With what dashed and dotted lines need, if there are such */
export const withDashes = <Edges extends EdgePrimitives>(
  edges: Edges,
  isDashed: boolean,
): Edges =>
  isDashed
    ? {
        ...edges,
        layers: [LAYER],
        variables: Object.fromEntries(
          NAMES.map((name) => [name, { type: "number", default: 0 } as const]),
        ),
      }
    : edges;

type Generated = ReturnType<typeof generateEdgeProgram>;
interface Inner {
  readonly pickingFrameBuffer: WebGLFramebuffer | null;
  readonly internals: { primitives: { readonly edges?: EdgePrimitives } };
  createEdgeLabelPrograms: () => unknown;
  edgeProgram: Generated["edgeProgram"];
  edgeFramePass: Generated["framePass"];
  edgeVariableEntries: [string, unknown][];
  edgePathsByName: Map<string, unknown>;
}

type Make = (
  gl: WebGL2RenderingContext,
  pickingBuffer: WebGLFramebuffer | null,
  sigma: Sigma,
  edges: EdgePrimitives,
) => Generated;

// All is drawn anew with the next picture. A drawing that the browser has taken away has them once it is given back
function exchange(sigma: Sigma, edges: EdgePrimitives, make: Make): void {
  const inner = sigma as unknown as Inner;
  inner.internals.primitives = { ...inner.internals.primitives, edges };
  const gl = sigma.getWebGLContext();
  if (gl.isContextLost()) return;
  const end = beginAll(gl, (it) => void make(it, null, sigma, edges));
  let made: Generated;
  try {
    made = make(gl, inner.pickingFrameBuffer, sigma, edges);
  } finally {
    end();
  }
  inner.edgeProgram.kill();
  inner.edgeFramePass.kill();
  inner.edgeProgram = made.edgeProgram;
  inner.edgeFramePass = made.framePass;
  inner.createEdgeLabelPrograms = () => made.createLabelPrograms();
  inner.edgeVariableEntries = Object.entries(made.variables);
  inner.edgePathsByName = new Map(made.paths.map((path) => [path.name, path]));
  sigma.refresh({ schedule: true });
}

/**
 * To be told of the styles before they are drawn, which it hands back: the first line among them with parts of other looks has the
 * drawing's programs for its edges, which are made of these parts, exchanged for others, made by `make`. `isDashed`: it
 * was made with those
 */
export function lining(
  sigma: object,
  edges: EdgePrimitives,
  make: Make,
  isDashed: boolean,
): (styles: Styles) => Styles {
  return (styles) => {
    if (!isDashed && hasParts({ styles, boxes: { isAny: !!styles.sized } })) {
      isDashed = true;
      // The library's types tell a drawing from others by the parts that it is made of
      exchange(sigma as Sigma, withDashes(edges, true), make);
    }
    return styles;
  };
}
