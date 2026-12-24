// The line of an edge that goes round all that stands between its ends (layout/line.ts), as a path of the drawing library.
import type { EdgePath } from "sigma/rendering";
import type { DrawnEdge } from "./graph.ts";
import { attribute, number } from "./path-ranks.js";

const PARTS = 24;

// The library has the vertices at even steps of t from the source to the head of the arrow, so where they are is not
// known here. A corner takes three steps, in which the line hardly moves: straight on, across, and straight on the other
// way. Each has a vertex then, and the line its full width on both sides. The library draws the head of an arrow over
// the last part of t: there it goes along the line evenly
const GLSL = `
const float ROUND_STEP = 1.0 / ${PARTS}.0;
const float ROUND_QUICK = 0.02;

// The lengths of the way out, along and back
vec3 round_parts(vec2 source, vec2 target) {
  float high = abs(target.y - source.y);
  float left = source.x - v_round * high;
  return vec3(source.x - left, high, target.x - left);
}

float path_round_length(vec2 source, vec2 target) {
  vec3 parts = round_parts(source, target);
  return parts.x + parts.y + parts.z;
}

// From twice as much before a corner to as much after it, in three steps
vec2 round_corner(float steps, vec2 corner, vec2 from, vec2 to, float little) {
  return corner + little * (max(steps - 1.0, 0.0) * to - max(2.0 - steps, 0.0) * from);
}

vec2 path_round_position(float t, vec2 source, vec2 target) {
  vec3 parts = round_parts(source, target);
  float whole = max(parts.x + parts.y + parts.z, 0.000001);
  float little = max(min(0.1 * min(parts.x, parts.z), 0.0005 * whole), 0.0000001);
  vec2 along = vec2(0.0, target.y < source.y ? -1.0 : 1.0);
  vec2 back = vec2(1.0, 0.0);
  vec2 one = vec2(source.x - parts.x, source.y);
  vec2 two = vec2(one.x, target.y);
  float even = clamp((parts.z - 3.0 * little) / whole, 0.000001, 0.5);
  float first = ROUND_QUICK + 3.0 * ROUND_STEP;
  float after = 1.0 - even - ROUND_QUICK;
  float second = after - 3.0 * ROUND_STEP;
  if (t < ROUND_QUICK) return mix(source, one + 2.0 * little * back, t / ROUND_QUICK);
  if (t < first) return round_corner((t - ROUND_QUICK) / ROUND_STEP, one, -back, along, little);
  if (t < second) return mix(one + 2.0 * little * along, two - 2.0 * little * along, (t - first) / (second - first));
  if (t < after) return round_corner((t - second) / ROUND_STEP, two, along, back, little);
  vec2 last = target - even * whole * back;
  if (t < 1.0 - even) return mix(two + 2.0 * little * back, last, (t - after) / ROUND_QUICK);
  return target - (1.0 - t) * whole * back;
}
`;

export const pathRound = () =>
  ({
    name: "round",
    segments: PARTS,
    minBodyLengthRatio: 0,
    linearParameterization: true,
    glsl: GLSL,
    uniforms: [],
    attributes: [attribute("round")],
    variables: { round: number(0) },
  }) as const satisfies EdgePath;

/** What the path is told of an edge */
export const ROUND = { round: ({ round }: DrawnEdge) => round ?? 0 };
