// The line of an edge that runs straight along one axis, goes over to the other place between two shares of its way and
// runs straight on (layout/line.ts), as a path of the drawing library.
import type { EdgePath } from "sigma/rendering";
import type { DrawnEdge } from "./graph.ts";

// The library draws the head of an arrow over the last part of t, as long a part as the head is of the path's length. So
// near its target t goes along the line evenly: over two fifths of the whole at most where that is straight, which holds
// the node and the head of a short line too, and where it is bent at once by a curve that ends as fast as that (a
// rational spline; Gregory, Delbourgo, 1982). The straight part at the source is passed quickly, and most of t belongs to
// the bent part, which needs the vertices. Its length is by Gauss's rule of five points, within 0.2 % of the true one.
const GLSL = `
vec2 ranks_turned(vec2 way) {
  return v_rankAxis < 0.5 ? way : way.yx;
}

// The lengths of the straight part before the bent one, of that, and of the straight part after it
vec3 ranks_parts(vec2 way) {
  float run = max(abs(way.x), 0.000001);
  vec3 across = 6.0 * abs(way.y) * vec3(0.0447095, 0.1775127, 0.25);
  float bent = run * (v_rankTo - v_rankFrom);
  vec3 at = sqrt(bent * bent + across * across);
  float bend = dot(at, vec3(0.2369269, 0.4786287, 0.2844444));
  return vec3(run * v_rankFrom, bend, run * (1.0 - v_rankTo));
}

float path_ranks_length(vec2 source, vec2 target) {
  vec3 parts = ranks_parts(ranks_turned(target - source));
  return parts.x + parts.y + parts.z;
}

// How much of the straight part at the target is still ahead, as much of t before its end: evenly at first
float ranks_ahead(float back, float even, float part, float end) {
  return back < even ? back : even + (part - even) * (back - even) / max(end - even, 0.000001);
}

// How much of the way along the axis is behind at t
float ranks_along(float t, vec2 way) {
  float run = max(abs(way.x), 0.000001);
  vec3 parts = ranks_parts(way);
  float whole = parts.x + parts.y + parts.z;
  float start = parts.x > 0.0 ? 0.04 : 0.0;
  if (t < start) return v_rankFrom * t / start;
  float part = parts.z / whole;
  float even = min(part, 0.4);
  float end = part > even ? even + 0.04 : even;
  if (1.0 - t < end) return 1.0 - ranks_ahead(1.0 - t, even, part, end) * whole / run;
  float share = 1.0 - start - end;
  float bent = v_rankTo - v_rankFrom;
  float p = (t - start) / share;
  float q = p * (1.0 - p);
  // The steeper it is, the more it turns at its ends
  float slow = clamp(run * bent / parts.y, 0.2, 1.0);
  float fast = parts.z > 0.0 ? slow : clamp(whole * share / (run * bent), 0.1, 1000.0);
  return v_rankFrom + bent * (p * p + slow * q) / (1.0 + (slow + fast - 2.0) * q);
}

vec2 path_ranks_position(float t, vec2 source, vec2 target) {
  vec2 way = ranks_turned(target - source);
  float along = ranks_along(t, way);
  float over = smoothstep(v_rankFrom, v_rankTo, along);
  // One of several between two nodes keeps a little beside the others
  float apart = smoothstep(0.0, 0.08, along) * smoothstep(0.0, 0.08, 1.0 - along);
  vec2 at = vec2(way.x * along, way.y * over + v_rankAside * abs(way.x) * apart);
  return source + ranks_turned(at);
}
`;

// As WebGL calls it
const FLOAT = 5126;
export const attribute = (name: string) =>
  ({ name, size: 1, type: FLOAT }) as const;
export const number = (value: number) =>
  ({ type: "number", default: value }) as const;

export const pathRanks = () =>
  ({
    name: "ranks",
    segments: 32,
    minBodyLengthRatio: 0,
    // Which says that t is even near the ends: nothing that the package draws asks for more
    linearParameterization: true,
    glsl: GLSL,
    uniforms: [],
    attributes: ["rankAxis", "rankFrom", "rankTo", "rankAside"].map(attribute),
    variables: {
      // 0: along x; 1: along y
      rankAxis: number(0),
      rankFrom: number(0),
      rankTo: number(1),
      rankAside: number(0),
    },
  }) as const satisfies EdgePath;

/** What the path is told of an edge */
export const RANKS = {
  rankAxis: ({ ranks }: DrawnEdge) => (ranks?.along === "y" ? 1 : 0),
  rankFrom: ({ ranks }: DrawnEdge) => ranks?.from ?? 0,
  rankTo: ({ ranks }: DrawnEdge) => ranks?.to ?? 1,
  rankAside: ({ ranks }: DrawnEdge) => ranks?.aside ?? 0,
};
