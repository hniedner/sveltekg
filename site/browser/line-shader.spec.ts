// The lines of edges as the graphics card has them, beside where the package itself reckons them (src/lib/layout/line.ts),
// by which names keep clear of them and labels of edges lie on them. The shader of the lines is run by itself.
import { expect, test, type Page } from "@playwright/test";
import type { DrawnEdge } from "../../src/lib/graph.ts";
import { cornersOf, pointOn, type Line } from "../../src/lib/layout/line.ts";
import { ONE, pathOne } from "../../src/lib/path-one.ts";

type Spot = readonly [x: number, y: number];
const STEPS = 400;
// As floats have it at these places
const NEAR = 0.05;
// What the library says of a node, for a loop: a radius of 10
const SIZE = 10;

/** The places on the line at even steps of t, and its length as the shader has it */
async function drawn(page: Page, edge: Partial<DrawnEdge>, ends: [Spot, Spot]) {
  const { glsl, attributes } = pathOne();
  const told = Object.fromEntries(
    Object.entries(ONE).map(([name, value]) => [
      name,
      value(edge as DrawnEdge),
    ]),
  );
  return page.evaluate(
    ({ glsl, names, told, ends, STEPS, SIZE }) => {
      const gl = document.createElement("canvas").getContext("webgl2")!;
      const program = gl.createProgram();
      const parts = [
        `#version 300 es
        precision highp float;
        ${names.map((name) => `uniform float v_${name};`).join("\n")}
        const float v_sourceNodeSize = ${SIZE}.0;
        const float u_correctionRatio = 1.0;
        const float u_sizeRatio = 1.0;
        uniform vec4 ends;
        out vec3 place;
        ${glsl}
        void main() {
          place = vec3(path_one_position(float(gl_VertexID) / ${STEPS}.0, ends.xy, ends.zw), path_one_length(ends.xy, ends.zw));
          gl_Position = vec4(0.0);
          gl_PointSize = 1.0;
        }`,
        "#version 300 es\nprecision highp float;\nout vec4 c;\nvoid main() { c = vec4(1.0); }",
      ];
      parts.forEach((source, i) => {
        const shader = gl.createShader(
          i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER,
        )!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        const wrong = gl.getShaderInfoLog(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw new Error(String(wrong));
      });
      gl.transformFeedbackVaryings(program, ["place"], gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(program);
      gl.useProgram(program);
      for (const [name, value] of Object.entries(told))
        gl.uniform1f(gl.getUniformLocation(program, `v_${name}`), value);
      gl.uniform4f(
        gl.getUniformLocation(program, "ends"),
        ...(ends.flat() as [number, number, number, number]),
      );
      const all = new Float32Array(3 * (STEPS + 1));
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, buffer);
      gl.bufferData(
        gl.TRANSFORM_FEEDBACK_BUFFER,
        all.byteLength,
        gl.DYNAMIC_READ,
      );
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffer);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS, 0, STEPS + 1);
      gl.endTransformFeedback();
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, all);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      const places = Array.from(
        { length: STEPS + 1 },
        (_, i): [number, number] => [all[3 * i], all[3 * i + 1]],
      );
      return { places, long: all[2] };
    },
    {
      glsl,
      names: attributes.map(({ name }) => name),
      told,
      ends,
      STEPS,
      SIZE,
    },
  );
}

const between = ([ax, ay]: Spot, [bx, by]: Spot) =>
  Math.hypot(ax - bx, ay - by);

// How far a place is from what joins these
function away(place: Spot, line: readonly Spot[]): number {
  let least = Infinity;
  for (let i = 1; i < line.length; i += 1) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const [wx, wy] = [bx - ax, by - ay];
    const share =
      ((place[0] - ax) * wx + (place[1] - ay) * wy) / (wx * wx + wy * wy || 1);
    const at = Math.min(1, Math.max(0, share));
    least = Math.min(least, between(place, [ax + at * wx, ay + at * wy]));
  }
  return least;
}

const lengthOf = (line: readonly Spot[]) =>
  line.slice(1).reduce((sum, spot, i) => sum + between(line[i], spot), 0);

const reckoned = (line: Line, [a, b]: [Spot, Spot]): Spot[] => {
  const [from, to] = [a, b].map(([x, y]) => ({ x, y }));
  const all =
    "round" in line
      ? cornersOf(line.round, from, to)
      : Array.from({ length: 2001 }, (_, i) =>
          pointOn(line, from, to, i / 2000),
        );
  return all.map(({ x, y }) => [x, y]);
};

const ranks = (along: "x" | "y", from: number, to: number) => ({
  edge: {
    path: "ranks",
    ranks: { along, from, to, aside: 0, apart: 0 },
  } as const,
  line: { along, from, to } as const,
});
const bent = (bend: number) => ({
  edge: { path: "curved", curvature: -2 * bend } as const,
  line: { bend } as const,
});
const round = (by: number) => ({
  edge: { path: "round", round: by } as const,
  line: { round: by } as const,
});
const LINES = {
  "a straight line": { edge: { path: "line" }, line: { bend: 0 } },
  "a line that is bent to one side": bent(0.25),
  "a line that is bent to the other side": bent(-0.6),
  "a line along ranks side by side": ranks("x", 0.2, 0.7),
  "a line along ranks one over the other": ranks("y", 0, 0.35),
  "a line along ranks that is bent to its end": ranks("x", 0.6, 1),
  "a line along ranks that is bent all the way": ranks("y", 0, 1),
  "a line that goes round others": round(0.4),
  "a line that goes far round others": round(1.5),
} satisfies Record<string, { edge: Partial<DrawnEdge>; line: Line }>;
// As the package has them: ranks lie apart, and a line that goes round comes to its target from the left
const ENDS: Record<string, [Spot, Spot]> = {
  "up and to the right": [
    [20, 30],
    [220, 190],
  ],
  "down and to the left": [
    [150, 120],
    [110, -60],
  ],
  "nearly straight": [
    [0, 0],
    [300, 4],
  ],
};
const turned = ([x, y]: Spot): Spot => [y, x];
const endsFor = (line: Line, [from, to]: [Spot, Spot]): [Spot, Spot] =>
  "along" in line && line.along === "y"
    ? [turned(from), turned(to)]
    : [from, to];

test.beforeEach(({ page }) => page.goto("/?case=single"));

for (const [what, { edge, line }] of Object.entries(LINES))
  test(`${what} is drawn where the package reckons it, all of it and as long`, async ({
    page,
  }) => {
    for (const [way, some] of Object.entries(ENDS)) {
      const ends = endsFor(line, some);
      const { places, long } = await drawn(page, edge, ends);
      const whole = reckoned(line, ends);
      // Corners are cut by a trifle, which grows with the line
      const near = NEAR + ("round" in line ? 0.002 * lengthOf(whole) : 0);
      const off = Math.max(...places.map((place) => away(place, whole)));
      const left = Math.max(...whole.map((place) => away(place, places)));
      expect.soft(off, `${way}: off the line`).toBeLessThan(near);
      expect.soft(left, `${way}: left out`).toBeLessThan(near + NEAR);
      expect.soft(between(places[0], ends[0]), way).toBeLessThan(NEAR);
      expect.soft(between(places[STEPS], ends[1]), way).toBeLessThan(NEAR);
      expect
        .soft(Math.abs(long / lengthOf(whole) - 1), `${way}: length`)
        .toBeLessThan(0.005);
    }
  });

// The library draws the head over so large a part of t as it is of the line's length: elsewhere it would be drawn out
for (const what of [
  "a line along ranks side by side",
  "a line along ranks that is bent all the way",
  "a line that goes round others",
] as const)
  test(`${what} leaves its arrow head as long as it is told`, async ({
    page,
  }) => {
    const { edge } = LINES[what];
    const ends = ENDS["up and to the right"];
    const { places, long } = await drawn(page, edge, ends);
    const head = 8;
    const from = places[Math.round(STEPS * (1 - head / long))];
    expect(between(from, places[STEPS]) / head).toBeGreaterThan(0.85);
    expect(between(from, places[STEPS]) / head).toBeLessThan(1.15);
  });

test("a loop leaves its node and comes back to it, and its tip is up and to the right, as far as it is told", async ({
  page,
}) => {
  const loop = { path: "line", loopRadius: 3 } as const;
  const { places, long } = await drawn(page, loop, [
    [50, 60],
    [50, 60],
  ]);
  const tip = places[STEPS / 2];
  const side = (3 * SIZE) / Math.SQRT2;
  expect(between(tip, [50 + side, 60 + side])).toBeLessThan(NEAR);
  expect(between(places[0], [50, 60])).toBeLessThan(NEAR);
  expect(between(places[STEPS], [50, 60])).toBeLessThan(NEAR);
  expect(Math.max(...places.map((at) => between(at, [50, 60])))).toBeCloseTo(
    3 * SIZE,
    0,
  );
  expect(Math.abs(long / lengthOf(places) - 1)).toBeLessThan(0.01);
});
