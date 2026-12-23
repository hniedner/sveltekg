// The line of an edge that goes round all that stands between its ends (layout/line.ts), as a path of the drawing library.
import type { EdgePath } from "sigma/rendering";
import type { DrawnEdge } from "./graph.ts";
import { attribute, number } from "./path-ranks.js";

const PARTS = 16;

// Its corners are at vertices, which are so many as there are parts. The library draws the head of an arrow over the
// last part of t: there it goes along the line evenly
const GLSL = `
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

vec2 path_round_position(float t, vec2 source, vec2 target) {
  vec3 parts = round_parts(source, target);
  float left = source.x - parts.x;
  float first = 1.0 / ${PARTS}.0;
  if (t < first) return vec2(source.x - parts.x * t / first, source.y);
  // Also where both ends are on one place
  float even = max(0.9 * parts.z / max(parts.x + parts.y + parts.z, 0.000001), 0.000001);
  float last = max(2.0, floor((1.0 - even) * ${PARTS}.0 - 0.01)) / ${PARTS}.0;
  if (t < last) return vec2(left, mix(source.y, target.y, (t - first) / (last - first)));
  if (t < 1.0 - even) return vec2(left + 0.1 * parts.z * (t - last) / (1.0 - even - last), target.y);
  return vec2(target.x - 0.9 * parts.z * (1.0 - t) / even, target.y);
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
