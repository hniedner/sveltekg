// A regular octagon, flat side up. 0.92388 is the cosine of 22.5 degrees: its sides' distance from the centre for
// corners at `size`
export const OCTAGON = {
  name: "octagon",
  glsl: `float sdf_octagon(vec2 uv, float size) {
    vec2 p = abs(uv);
    return max(max(p.x, p.y), (p.x + p.y) * 0.70710678) - size * 0.92387953;
  }`,
  inradiusFactor: 0.92387953,
};
