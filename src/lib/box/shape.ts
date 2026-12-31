// The shape of a box for the drawing library: a rounded rectangle whose proportion and corners are each node's own.
// Its own shape beside the library's rectangle, whose parameters are one for all nodes. Edge ends and the pointer follow
// it by themselves.
const attribute = (name: "boxRatio" | "boxCorner") => ({
  name,
  size: 1 as const,
  // WebGL's FLOAT
  type: 5126,
  source: name,
});

export const BOX = {
  name: "box",
  // In the shape's own space, where 1 is half of the longer side on the screen; `boxCorner` is a share of that. `size` is
  // that less a pixel, for the library's antialiasing: a box would be two pixels smaller than it is measured
  glsl: `float sdf_box(vec2 uv, float size, float boxRatio, float boxCorner) {
    vec2 halves = boxRatio >= 1.0 ? vec2(1.0, 1.0 / boxRatio) : vec2(boxRatio, 1.0);
    float r = min(boxCorner, min(halves.x, halves.y));
    vec2 d = abs(uv) - (halves - r);
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
  }`,
  uniforms: [],
  attributes: [attribute("boxRatio"), attribute("boxCorner")],
  variables: {
    boxRatio: { type: "number" as const, default: 1 },
    boxCorner: { type: "number" as const, default: 0 },
  },
  // By which a border is as wide in pixels as on a square
  inradiusFactor: 1,
};
