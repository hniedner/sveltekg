// The line of an edge as a path of the drawing library: straight, bent, a loop, along the ranks or round what stands
// between its ends (layout/line.ts).
//
// All of them are one path, and it has no branch, for the time until the first picture. The library writes out the place on
// each path some ten times in its programs, twice of them in a search among the shapes of nodes. On Windows a compiler for
// Direct3D has to work through all of that, and takes longer than in step with it: 6.3 seconds with five paths, two of
// which had branches, and 1.3 with this one (docs/decisions/002-graph-stack.md). So another kind of line is another term
// here, or another one to take at the end, and never a second path, an `if`, a loop or an early `return`.
import type { EdgePath } from "sigma/rendering";
import type { DrawnEdge } from "./graph.ts";

// Of t, that a corner of a line that goes round takes: three of them
const STEP = 1 / 24;

// A loop leaves its node up and to the right. It is a curve with these two places to bend to, between which are 80
// degrees, and its tip is as far away as it is told: the curve comes three quarters as far as they are
const [MIDDLE, ASIDE] = [Math.PI / 4, (40 * Math.PI) / 180];
const FAR = 1 / (0.75 * Math.cos(ASIDE));
const [OUT, BACK] = [MIDDLE - ASIDE, MIDDLE + ASIDE].map((angle) => ({
  x: FAR * Math.cos(angle),
  y: FAR * Math.sin(angle),
}));

/** Where a loop is at `t`, of one whose tip is one away from the middle of its node; y grows upwards */
export const loopAt = (t: number, axis: "x" | "y"): number =>
  3 * t * (1 - t) * ((1 - t) * OUT[axis] + t * BACK[axis]);

// Of one whose tip is one away
function lengthOfLoop(): number {
  const pieces = 16;
  const chord = (i: number, axis: "x" | "y") =>
    loopAt((i + 1) / pieces, axis) - loopAt(i / pieces, axis);
  let long = 0;
  for (let i = 0; i < pieces; i += 1)
    long += Math.hypot(chord(i, "x"), chord(i, "y"));
  return long;
}

/** Between so many and one vertices it is drawn */
export const SEGMENTS = 32;

const vec2 = (at: typeof OUT) => `vec2(${at.x.toFixed(9)}, ${at.y.toFixed(9)})`;

// The library draws the head of an arrow from the side of its target on, for which it looks in the second half of t alone:
// where more of the line than that is in a wide box, it would draw the head under it. So what is deep in the box is
// passed ten times as fast, and its side is at 0.55 of t (`v_covered`).
const BENT = `
${/* How much at its end is passed so fast, of a line that is in the box for such a share of its length */ ""}
float one_deep(float inside) {
  return max(0.0, inside - 0.45) / 0.9;
}

${/* Of a straight or a bent one. From the side of the box on most of what is left goes evenly, with the head, and the rest slowly */ ""}
float one_passed(float t) {
  float deep = one_deep(v_covered);
  float left = 1.0 - t;
  float free = 1.0 - v_covered;
  float evenly = left < 0.1 * deep ? 10.0 * left : left + 0.9 * deep;
  float turn = 0.45 + 0.8 * free;
  float slowly = v_covered + 0.8 * free + (left - turn) * 0.2 * free / (1.0 - turn);
  return deep > 0.0 ? 1.0 - (left < turn ? evenly : slowly) : t;
}

float one_loop() {
  return v_loopRadius * v_sourceNodeSize * u_correctionRatio / u_sizeRatio;
}

${/* Without a bend it is straight, and with both ends at one node only the loop is left of it */ ""}
vec2 one_bent(float at, vec2 source, vec2 way) {
  float t = one_passed(at);
  float u = 1.0 - t;
  return source + t * way + 2.0 * u * t * v_curvature * vec2(-way.y, way.x)
    + 3.0 * t * u * one_loop() * (u * ${vec2(OUT)} + t * ${vec2(BACK)});
}

float one_speed(float t, vec2 way) {
  return length(way + 2.0 * (1.0 - 2.0 * t) * v_curvature * vec2(-way.y, way.x));
}

${/* By Gauss's rule of five points */ ""}
float one_bent_length(vec2 way) {
  return 0.1184634425 * (one_speed(0.0469100771, way) + one_speed(0.9530899229, way))
    + 0.2393143353 * (one_speed(0.2307653450, way) + one_speed(0.7692346550, way))
    + 0.2844444444 * length(way) + one_loop() * ${lengthOfLoop().toFixed(9)};
}
`;

// The library draws the head of an arrow over the last part of t, as long a part as the head is of the path's length. So
// near its target t goes along the line evenly: over two fifths of the whole at most where that is straight, which holds
// the node and the head of a short line too, or over more where a wide box is at its end (`v_rankEven`), and where it is
// bent at once by a curve that ends as fast as that (a rational spline; Gregory, Delbourgo, 1982). The straight part at the source is passed quickly, and most of t belongs to
// the bent part, which needs the vertices. Its length is by the same rule, within 0.2 % of the true one.
const RANKS = `
${/* So that it runs along x */ ""}
vec2 one_turned(vec2 way) {
  return v_rankAxis < 0.5 ? way : way.yx;
}

${/* As long as its straight parts would be all the way: one that leans is steeper there */ ""}
float one_level(vec2 way) {
  return length(vec2(max(abs(way.x), 0.000001), v_rankLean * way.y));
}

${/* The lengths of the straight part before the bent one, of that, and of the straight part after it */ ""}
vec3 one_ranks_parts(vec2 way) {
  float run = max(abs(way.x), 0.000001);
  float share = v_rankTo - v_rankFrom;
  vec3 across = abs(way.y) * mix(6.0 * vec3(0.0447095, 0.1775127, 0.25), vec3(share), v_rankLean);
  float bent = run * share;
  vec3 at = sqrt(bent * bent + across * across);
  float level = one_level(way);
  return vec3(level * v_rankFrom, dot(at, vec3(0.2369269, 0.4786287, 0.2844444)), level * (1.0 - v_rankTo));
}

${/* How much of the line its even part is, and how much of that is passed fast, deep in a box */ ""}
vec2 one_even(vec3 parts, vec2 way) {
  float whole = parts.x + parts.y + parts.z;
  float even = min(parts.z / whole, max(0.4, v_rankEven));
  return vec2(even, one_deep(min(even, v_covered * one_level(way) / whole)));
}

${/* How much of the way along x is behind */ ""}
float one_ranks_along(float t, vec2 way) {
  float run = one_level(way);
  vec3 parts = one_ranks_parts(way);
  float whole = parts.x + parts.y + parts.z;
  float start = parts.x > 0.0 ? 0.04 : 0.0;
  float part = parts.z / whole;
  vec2 evens = one_even(parts, way);
  float even = evens.x;
  float deep = evens.y;
  ${/* No more of t than there is of the line: with a little of it on none at all the line would have a gap there */ ""}
  float held = even - 0.9 * deep;
  float end = held + min(0.04, part - even);
  ${/* In the first part, in the last, evenly at its end, and in the bent one */ ""}
  float first = v_rankFrom * t / max(start, 0.000001);
  float left = 1.0 - t;
  float evenly = left < 0.1 * deep ? 10.0 * left : left + 0.9 * deep;
  float ahead = left < held ? evenly : even + (part - even) * (left - held) / max(end - held, 0.000001);
  float last = 1.0 - ahead * whole / run;
  float share = 1.0 - start - end;
  float bent = v_rankTo - v_rankFrom;
  float p = (t - start) / share;
  float q = p * (1.0 - p);
  ${/* The steeper it is, the more it turns at its ends */ ""}
  float slow = clamp(run * bent / parts.y, 0.2, 1.0);
  float fast = parts.z > 0.0 ? slow : clamp(whole * share / (run * bent), 0.1, 1000.0);
  float between = v_rankFrom + bent * (p * p + slow * q) / (1.0 + (slow + fast - 2.0) * q);
  return t < start ? first : left < end ? last : between;
}

vec2 one_ranks(float t, vec2 source, vec2 way) {
  float along = one_ranks_along(t, way);
  float over = mix(smoothstep(v_rankFrom, v_rankTo, along), along, v_rankLean);
  ${/* One of several between two nodes keeps a little beside the others */ ""}
  float apart = smoothstep(0.0, 0.08, along) * smoothstep(0.0, 0.08, 1.0 - along);
  vec2 beside = vec2(0.0, v_rankAside * abs(way.x)) + length(way) * vec2(v_besideAlong, v_besideOver);
  return source + one_turned(vec2(way.x * along, way.y * over) + apart * beside);
}
`;

// The library has the vertices at even steps of t from the source to the head of the arrow, so where they are is not
// known here. A corner takes three steps, in which the line hardly moves: straight on, across, and straight on the other
// way. Each has a vertex then, and the line its full width on both sides. The library draws the head of an arrow over
// the last part of t: there it goes along the line evenly
const ROUND = `
const float ONE_STEP = ${STEP.toFixed(9)};
const float ONE_QUICK = 0.02;

${/* The lengths of the way out, along and back */ ""}
vec3 one_round_parts(vec2 way) {
  float high = abs(way.y);
  return vec3(v_round * high, high, way.x + v_round * high);
}

${/* How far it has come in each part, one after the other, and all of that together */ ""}
vec2 one_round(float t, vec2 source, vec2 way) {
  vec3 parts = one_round_parts(way);
  float whole = max(parts.x + parts.y + parts.z, 0.000001);
  float little = max(min(0.1 * min(parts.x, parts.z), 0.0005 * whole), 0.0000001);
  float even = clamp((parts.z - 3.0 * little) / whole, 0.000001, 0.5);
  float first = ONE_QUICK + 3.0 * ONE_STEP;
  float after = 1.0 - even - ONE_QUICK;
  float second = after - 3.0 * ONE_STEP;
  ${/* Out, along, back, and back evenly */ ""}
  vec4 gone = clamp((vec4(t) - vec4(0.0, first, after, 1.0 - even)) / vec4(ONE_QUICK, second - first, ONE_QUICK, even), 0.0, 1.0);
  ${/* Of both corners: from twice as much before each to as much after it */ ""}
  vec2 steps = clamp((vec2(t) - vec2(ONE_QUICK, second)) / ONE_STEP, 0.0, 3.0);
  vec2 upTo = 2.0 - max(2.0 - steps, 0.0);
  vec2 past = max(steps - 1.0, 0.0);
  float across = gone.x * (2.0 * little - parts.x) + little * (past.y - upTo.x)
    + gone.z * (parts.z - even * whole - 2.0 * little) + gone.w * even * whole;
  float along = gone.y * (parts.y - 4.0 * little) + little * (past.x + upTo.y);
  return source + vec2(across, way.y < 0.0 ? -along : along);
}
`;

const GLSL = `${BENT}${RANKS}${ROUND}
vec2 path_one_position(float t, vec2 source, vec2 target) {
  vec2 way = target - source;
  vec2 bent = one_bent(t, source, way);
  vec2 ranks = one_ranks(t, source, one_turned(way));
  vec2 roundabout = one_round(t, source, way);
  return v_kind < 0.5 ? bent : v_kind < 1.5 ? ranks : roundabout;
}

float path_one_length(vec2 source, vec2 target) {
  vec2 way = target - source;
  float bent = one_bent_length(way);
  float ranks = dot(one_ranks_parts(one_turned(way)), vec3(1.0));
  float roundabout = dot(one_round_parts(way), vec3(1.0));
  return v_kind < 0.5 ? bent : v_kind < 1.5 ? ranks : roundabout;
}
`;

const KINDS = { line: 0, curved: 0, ranks: 1, round: 2 } as const;

/** What the path is told of an edge, each a number that its GLSL has by the same name after `v_` */
export const ONE = {
  kind: ({ path }: DrawnEdge) => KINDS[path],
  curvature: ({ curvature }: DrawnEdge) => curvature ?? 0,
  // 0: along x; 1: along y
  rankAxis: ({ ranks }: DrawnEdge) => (ranks?.along === "y" ? 1 : 0),
  rankFrom: ({ ranks }: DrawnEdge) => ranks?.from ?? 0,
  rankTo: ({ ranks }: DrawnEdge) => ranks?.to ?? 1,
  rankEven: ({ ranks }: DrawnEdge) => ranks?.even ?? 0,
  covered: ({ covered }: DrawnEdge) => covered ?? 0,
  rankLean: ({ ranks }: DrawnEdge) => ranks?.lean ?? 0,
  besideAlong: ({ ranks }: DrawnEdge) => ranks?.beside?.along ?? 0,
  besideOver: ({ ranks }: DrawnEdge) => ranks?.beside?.over ?? 0,
  rankAside: ({ ranks }: DrawnEdge) => ranks?.aside ?? 0,
  round: ({ round }: DrawnEdge) => round ?? 0,
  loopRadius: ({ loopRadius }: DrawnEdge) => loopRadius ?? 0,
};
const NAMES = Object.keys(ONE) as (keyof typeof ONE)[];

// As WebGL calls it
const FLOAT = 5126;
const NUMBER = { type: "number", default: 0 } as const;

export const pathOne = () =>
  ({
    name: "one",
    segments: SEGMENTS,
    minBodyLengthRatio: 0,
    // Which says that t is even near the ends: nothing that the package draws asks for more
    linearParameterization: true,
    // By which it has the size of its source, for a loop
    needsNodeSize: true,
    glsl: GLSL,
    uniforms: [],
    attributes: NAMES.map((name) => ({ name, size: 1, type: FLOAT })),
    variables: Object.fromEntries(NAMES.map((name) => [name, NUMBER])),
  }) as const satisfies EdgePath;
