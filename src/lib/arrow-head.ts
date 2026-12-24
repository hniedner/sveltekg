// The head of an arrow: the library's own, but less wide than the dot it points at, by the width of its line. Where the graph is drawn small a line
// keeps the width of a pixel, and a head that goes by that alone hides the dot.
import type { EdgeExtremity } from "sigma/rendering";

// Lengths are in widths of the line; the library draws lines and nodes twice as wide as it reckons. In front of a head that is shorter than the library has left room for the line goes
// on. A head of less than so many widths would be none
const glslOf = ({ name, glsl }: EdgeExtremity) => `
${glsl.replace(`extremity_${name}`, `extremity_${name}_whole`)}
float extremity_${name}(vec2 uv, float lengthRatio, float widthRatio) {
  float dot = 4.0 * v_targetNodeSize * u_correctionRatio / (u_sizeRatio * v_thickness);
  float part = min(1.0, max(2.5, dot - 1.0) / widthRatio);
  float base = lengthRatio * (1.0 - part);
  float head = extremity_${name}_whole(uv - vec2(base, 0.0), lengthRatio * part, widthRatio * part);
  return min(head, max(abs(uv.y) - 0.5, uv.x - base));
}
`;

export const noWiderThanDots = (head: EdgeExtremity): EdgeExtremity => ({
  ...head,
  glsl: glslOf(head),
});
