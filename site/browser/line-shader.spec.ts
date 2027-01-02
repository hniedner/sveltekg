// The lines of edges as the graphics card has them, beside where the package itself reckons them (src/lib/layout/line.ts),
// by which names keep clear of them and labels of edges lie on them. The shader of the lines is run by itself.
import { expect, test, type Page } from "@playwright/test";
import { FAR } from "../../src/lib/dashes.ts";
import { coveredBy, placeOn } from "../../src/lib/edge-line.ts";
import { facing } from "../../src/lib/facing.ts";
import type { DrawnEdge, DrawnNode } from "../../src/lib/graph.ts";
import { fetched } from "../../src/lib/layout/loaded.ts";
import { cornersOf, pointOn, type Line } from "../../src/lib/layout/line.ts";
import { ONE, pathOne } from "../../src/lib/path-one.ts";
import { laid } from "../../test/box-ranks.ts";

type Spot = readonly [x: number, y: number];
const STEPS = 400;
// As floats have it at these places
const NEAR = 0.05;
// What the library says of a node, for a loop: a radius of 10
const SIZE = 10;

/** The places on the line at even steps of t, how far along it each is, and its length, as the shader has them */
async function drawn(page: Page, edge: Partial<DrawnEdge>, ends: [Spot, Spot]) {
  const { glsl: path, attributes } = pathOne();
  const glsl = path + FAR;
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
        out vec4 place;
        ${glsl}
        void main() {
          float t = float(gl_VertexID) / ${STEPS}.0;
          vec2 at = path_one_position(t, ends.xy, ends.zw);
          place = vec4(at, path_one_length(ends.xy, ends.zw), dashes_far(t, ends.xy, ends.zw));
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
      const all = new Float32Array(4 * (STEPS + 1));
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
        (_, i): [number, number] => [all[4 * i], all[4 * i + 1]],
      );
      const far = places.map((_, i) => all[4 * i + 3]);
      return { places, far, long: all[2] };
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
// Into a box so wide that it takes all that is straight at the end, with the head of the arrow
const intoBox = (even: number, from = 0.2) => {
  const { edge, line } = ranks("x", from, 1 - even);
  return { edge: { ...edge, ranks: { ...edge.ranks, even } }, line };
};
// Gone over so far into the straight line, as a level one where its nodes leave it little room
const leaning = (along: "x" | "y", lean: number) => {
  const { edge, line } = ranks(along, 0.3, 0.7);
  const drawn = { ...edge, ranks: { ...edge.ranks, lean } };
  return { edge: drawn, line: { ...line, lean } };
};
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
  "a line along ranks into a wide box": intoBox(0.6),
  "a line along ranks into a box over nine tenths of it": intoBox(0.9, 0.04),
  "a level line that leans a little": leaning("x", 0.2),
  "an upright line that leans much": leaning("y", 0.9),
  "a level line that is straight by now": leaning("x", 1),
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

// From either end. Dashes are as long as that says, and a hundredth of the line is seen nowhere
for (const [what, { edge, line }] of Object.entries(LINES))
  test(`${what} tells how far along it each place is, for dashes`, async ({
    page,
  }) => {
    for (const [way, some] of Object.entries(ENDS)) {
      const { places, far, long } = await drawn(
        page,
        edge,
        endsFor(line, some),
      );
      const isBack = far[0] > far[STEPS];
      const told = far.map((at) => (isBack ? long - at : at));
      let gone = 0;
      const real = places.map((place, i) => {
        if (i > 0) gone += between(places[i - 1], place);
        return gone;
      });
      const off = real.map((at, i) => Math.abs(told[i] - at) / long);
      expect.soft(Math.max(...off), way).toBeLessThan(0.01);
      // Exactly from that end, which edges share
      const end = Math.min(far[0], far[STEPS]);
      expect.soft(Math.abs(end), `${way}: end`).toBeLessThan(NEAR);
      // Each stretch of it too, or dashes run together there
      const stretches = real.flatMap((at, i) => {
        const end = real.findIndex((other) => other - at >= long / 25);
        return end < 0 ? [] : [(told[end] - told[i]) / (real[end] - at)];
      });
      expect.soft(Math.min(...stretches), way).toBeGreaterThan(0.85);
      expect.soft(Math.max(...stretches), way).toBeLessThan(1.15);
    }
  });

// Of a box, by half its sides, that the line comes to: how long the head is that the library draws from its side on, and
// how far the line at its base leads past its tip
function headAt(
  { places, long }: Awaited<ReturnType<typeof drawn>>,
  [x, y]: Spot,
  [wide, high]: readonly [number, number],
  head: number,
) {
  const outside = ([atX, atY]: Spot) =>
    Math.max(Math.abs(atX - x) / wide, Math.abs(atY - y) / high) - 1;
  const at = (step: number): Spot => {
    const [a, b] = [places[Math.floor(step)], places[Math.floor(step) + 1]];
    const share = step % 1;
    return [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1])];
  };
  // As the library looks for the side of the box: by halving the second half of t, whatever is in the box before that
  let [less, more] = [STEPS / 2, STEPS];
  for (let i = 0; i < 12; i += 1) {
    const middle = (less + more) / 2;
    if (outside(at(middle)) < 0) more = middle;
    else less = middle;
  }
  const tip = (less + more) / 2;
  const base = tip - (STEPS * head) / long;
  const turned = (from: Spot, to: Spot) =>
    Math.atan2(to[1] - from[1], to[0] - from[0]);
  const off =
    turned(at(base - 0.5), at(base + 0.5)) - turned(at(base), at(tip));
  return {
    length: between(at(base), at(tip)),
    bend: 1 - Math.cos(off),
    // In sizes of the box: none where the head ends at its side
    beneath: Math.abs(outside(at(tip))),
  };
}

const boxed = (x: number, y: number, w: number) => ({
  ...{ x, y, size: w / 2, isScaled: true },
  box: { w, h: 36 } as DrawnNode["box"],
});
const HEAD = 10;
// As the drawing is told of a line to a box, from its own two nodes
const toBox = (
  edge: Pick<DrawnEdge, "path" | "ranks" | "curvature">,
  from: ReturnType<typeof boxed>,
  to: ReturnType<typeof boxed>,
) => ({ ...edge, covered: coveredBy(edge, from, to) });
const levelTo = (
  from: ReturnType<typeof boxed>,
  to: ReturnType<typeof boxed>,
  along: "x" | "y" = "x",
) =>
  toBox({ path: "ranks", ranks: facing(along, from, to, 0, HEAD) }, from, to);
for (const [one, other] of [
  [300, 40],
  [40, 300],
  [120, 120],
  [300, 300],
])
  test(`the head of a level line from a box ${one} wide to one ${other} wide is whole at every gap between them, and where they stand over each other`, async ({
    page,
  }) => {
    for (const gap of [-20, 0, 12, 20, 24, 30, 40, 64])
      for (const high of [-130, 130, 300]) {
        const to: Spot = [(one + other) / 2 + gap, high];
        const edge = levelTo(boxed(0, 0, one), boxed(...to, other));
        const line = await drawn(page, edge, [[0, 0], to]);
        const { length, bend } = headAt(line, to, [other / 2, 18], HEAD);
        const at = `gap ${gap}, height ${high}`;
        expect.soft(length, at).toBeGreaterThan(8);
        expect.soft(length, at).toBeLessThan(12);
        // From here on the library draws the line anew, towards a straight one from node to node
        expect.soft(bend, at).toBeLessThan(0.035);
      }
  });

const WIDE = [40, 120, 200, 284, 400];
for (const way of ["LR", "RL"] as const)
  test(`the head of a line from a small box ends at the side of the next one, however wide that is: ${way}`, async ({
    page,
  }) => {
    for (const wide of WIDE)
      for (const gap of [20, 40, 95, 200])
        for (const high of [0, 44]) {
          const on = way === "LR" ? 1 : -1;
          const to: Spot = [on * (30 + wide / 2 + gap), high];
          const edge = levelTo(boxed(0, 0, 60), boxed(...to, wide));
          const line = await drawn(page, edge, [[0, 0], to]);
          const { length, beneath } = headAt(line, to, [wide / 2, 18], HEAD);
          const at = `${wide} wide, gap ${gap}, height ${high}`;
          expect.soft(beneath, at).toBeLessThan(0.02);
          expect.soft(length, at).toBeGreaterThan(8);
          expect.soft(length, at).toBeLessThan(12);
        }
  });

for (const path of ["horizontal", "straight"] as const)
  test(`the head of a ${path} line is whole between boxes that stand over each other`, async ({
    page,
  }) => {
    for (const wide of [40, 120, 284, 400])
      for (const dx of [0, 1, 5, 12, 20, 40])
        for (const high of [60, -100, 160, 300]) {
          const [from, to] = [boxed(0, 0, 120), boxed(dx, high, wide)];
          const edge =
            path === "straight"
              ? toBox({ path: "line" }, from, to)
              : levelTo(from, to);
          const line = await drawn(page, edge, [
            [0, 0],
            [dx, high],
          ]);
          const { length, beneath } = headAt(
            line,
            [dx, high],
            [wide / 2, 18],
            HEAD,
          );
          const at = `${wide} wide, ${dx} aside, height ${high}`;
          expect.soft(beneath, at).toBeLessThan(0.02);
          expect.soft(length, at).toBeGreaterThan(8);
          expect.soft(length, at).toBeLessThan(12);
        }
  });

for (const curvature of [0, 0.25])
  test(`the head of a line that is ${curvature ? "curved" : "straight"} ends at the side of a wide box, and its dashes are counted there too`, async ({
    page,
  }) => {
    for (const wide of WIDE)
      for (const gap of [30, 60, 200])
        for (const high of [0, 44, -300]) {
          const to: Spot = [30 + wide / 2 + gap, high];
          const edge = toBox(
            { path: curvature ? "curved" : "line", curvature },
            boxed(0, 0, 60),
            boxed(...to, wide),
          );
          const line = await drawn(page, edge, [[0, 0], to]);
          const { length, beneath } = headAt(line, to, [wide / 2, 18], HEAD);
          const at = `${wide} wide, gap ${gap}, height ${high}`;
          expect.soft(beneath, at).toBeLessThan(0.02);
          expect.soft(length, at).toBeGreaterThan(7);
          expect.soft(length, at).toBeLessThan(13);
          let gone = 0;
          const off = line.places.map((place, i) => {
            if (i > 0) gone += between(line.places[i - 1], place);
            return Math.abs(line.far[i] - gone);
          });
          expect.soft(Math.max(...off), at).toBeLessThan(0.01 * line.long);
        }
  });

for (const direction of ["LR", "RL"] as const)
  test(`in a hierarchy too the head of a line ends at the side of a wide box: ${direction}`, async ({
    page,
  }) => {
    await fetched("hierarchy");
    for (const letters of [4, 12, 24, 34, 50, 70, 100, 200, 380]) {
      // Which is not broken into lines, as a name is
      const data = { note: "m".repeat(letters) };
      const { lines, boxes } = laid({
        data: {
          nodes: [
            { id: "a", label: "Mill", type: "box" },
            { id: "b", label: "Flour", type: "box", data },
            { id: "c", label: "Bread", type: "box", data },
          ],
          edges: [
            { source: "a", target: "b" },
            { source: "a", target: "c" },
          ],
        },
        graphStyle: {
          nodeTypes: { box: { box: { maxWidth: 3000, noteBy: "note" } } },
        },
        options: { direction },
        view: { width: 1140, height: 780 },
      });
      for (const { edge, to, through } of lines) {
        const [from, end] = [through[0], through[through.length - 1]].map(
          ({ x, y }): Spot => [x, y],
        );
        const line = await drawn(page, edge, [from, end]);
        const { left, right, low, high } = boxes.get(to)!;
        const halves = [(right - left) / 2, (high - low) / 2] as const;
        const { length, beneath } = headAt(line, end, halves, HEAD);
        const at = `${right - left} wide, ${end[0] - from[0]} away`;
        expect.soft(beneath, at).toBeLessThan(0.02);
        expect.soft(length, at).toBeGreaterThan(8);
        expect.soft(length, at).toBeLessThan(12);
      }
    }
  });

test("a level line between two nodes that stand over each other is straight, also beside another one, and as long as it is told", async ({
  page,
}) => {
  const from = { x: 20, y: 30, size: 10 };
  for (const [x, apart] of [
    [20, 0],
    [20, 8],
    [21, -8],
  ]) {
    const to = { x, y: 230, size: 10 };
    const ranks = facing("x", from, to, apart);
    const edge = { path: "ranks", ranks } as const;
    const { places, far, long } = await drawn(page, edge, [
      [from.x, from.y],
      [to.x, to.y],
    ]);
    const told = Array.from({ length: 2001 }, (_, i): Spot => {
      const at = placeOn(edge, from, to, i / 2000);
      return [at.x, at.y];
    });
    const off = Math.max(...places.map((place) => away(place, told)));
    expect.soft(off).toBeLessThan(NEAR);
    // As far to the side as it is told, which is left of its way
    const [atX, atY] = places[STEPS / 2];
    const share = (atY - from.y) / (to.y - from.y);
    const aside = atX - from.x - share * (x - from.x);
    expect.soft(Math.abs(aside + apart)).toBeLessThan(NEAR);
    expect.soft(long).toBeGreaterThan(199);
    // From either end
    const gone = Math.min(far[STEPS / 2], long - far[STEPS / 2]);
    const way = Math.min(share, 1 - share) * long;
    expect.soft(Math.abs(gone - way)).toBeLessThan(1);
  }
});

test("of several lines between two dots almost over each other each tells how far along it a place is, for dashes", async ({
  page,
}) => {
  const from = { x: 20, y: 30, size: 10 };
  for (const wide of [-5, 3, 4, 5, 6, 8, 12])
    for (const apart of [-5, 5]) {
      const to = { x: from.x + wide, y: 230, size: 10 };
      const ranks = facing("x", from, to, apart);
      const { places, far, long } = await drawn(
        page,
        { path: "ranks", ranks },
        [
          [from.x, from.y],
          [to.x, to.y],
        ],
      );
      const isBack = far[0] > far[STEPS];
      let gone = 0;
      const off = places.map((place, i) => {
        if (i > 0) gone += between(places[i - 1], place);
        return Math.abs((isBack ? long - far[i] : far[i]) - gone);
      });
      // But for the way to the side and back, which is not counted
      expect.soft(Math.max(...off), `${wide} wide`).toBeLessThan(10);
    }
});

// The numbers of an edge are not quite the same in each pixel of it, and its dashes are counted from one end in all of them
test("a line whose straight parts are equally long has its dashes from one end, whichever is longer by a rounding", async ({
  page,
}) => {
  const ends = ENDS["up and to the right"];
  const tell = async (from: number) =>
    (await drawn(page, ranks("x", from, 0.7).edge, ends)).far;
  const [less, more] = [await tell(0.299999), await tell(0.300001)];
  const off = less.map((far, i) => Math.abs(far - more[i]));
  expect(Math.max(...off)).toBeLessThan(NEAR);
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

// A part of t in which the line does not move leaves two vertices on one place, and a gap in the line
for (const even of [0.55, 0.60001, 0.61])
  test(`a line along ranks whose straight end is ${even} of it moves with every step`, async ({
    page,
  }) => {
    const { edge } = ranks("x", 0.2, 1 - even);
    const line = { ...edge, ranks: { ...edge.ranks, even: 0.6 } };
    const { places } = await drawn(page, line, [
      [0, 0],
      [300, 0],
    ]);
    // The library's pieces of a line are not much longer
    const piece = STEPS / 50;
    const moved = places
      .filter((_, i) => i % piece === 0)
      .map((place, i, all) => (i > 0 ? between(all[i - 1], place) : 1));
    expect(Math.min(...moved)).toBeGreaterThan(0.1);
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
