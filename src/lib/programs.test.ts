import { expect, test } from "vitest";
import { beginAll } from "./programs.ts";

type Sources = readonly [string, string];
const NODES: Sources = ["where nodes are", "how nodes look"];
const EDGES: Sources = ["where edges are", "how edges look"];

interface Program {
  readonly parts: string[];
  isLinked?: boolean;
}

// A context that keeps the order in which programs are begun and waited for. As in a browser only what is compiled can be
// linked
function context() {
  const told: string[] = [];
  const sources = new Map<object, string>();
  const compiled = new Set<object>();
  // Only as the kind it was made as
  const isRight = (shader: { kind?: number }) =>
    (shader.kind === 1) === sources.get(shader)!.startsWith("where");
  const names = (program: Program) => program.parts.join(" + ");
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    createShader: (kind: number) => ({ kind }),
    shaderSource: (shader: object, source: string) =>
      void sources.set(shader, source),
    compileShader: (shader: object) =>
      void (isRight(shader) && compiled.add(shader)),
    getShaderParameter(shader: object) {
      told.push(`wait for ${sources.get(shader)}`);
      return compiled.has(shader);
    },
    createProgram: (): Program => ({ parts: [] }),
    attachShader: (program: Program, shader: object) =>
      void program.parts.push(
        compiled.has(shader) ? sources.get(shader)! : "nothing",
      ),
    linkProgram(program: Program) {
      told.push(`begin ${names(program)}`);
      program.isLinked = !program.parts.includes("nothing");
    },
    getProgramParameter(program: Program) {
      told.push(`wait for ${names(program)}`);
      return program.isLinked === true;
    },
  };
  return { gl: Object.create(gl) as WebGL2RenderingContext, told };
}

function shadersOf(gl: WebGL2RenderingContext, sources: Sources) {
  return sources.map((source) => {
    const kind = source.startsWith("where")
      ? gl.VERTEX_SHADER
      : gl.FRAGMENT_SHADER;
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(`${source} is wrong`);
    return shader;
  });
}

function linked(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  shaders: readonly WebGLShader[],
) {
  shaders.forEach((shader) => gl.attachShader(program, shader));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error("The program is wrong");
  return (program as unknown as Program).parts;
}

// As the drawing library makes one: each part is waited for, then the whole
function make(gl: WebGL2RenderingContext, sources: Sources) {
  const shaders = shadersOf(gl, sources);
  return linked(gl, gl.createProgram(), shaders);
}

const makeAll = (all: readonly Sources[]) => (gl: WebGL2RenderingContext) =>
  all.forEach((sources) => make(gl, sources));

test("all programs are begun before one is waited for, and none is made twice", () => {
  const { gl, told } = context();
  beginAll(gl, makeAll([NODES, EDGES]));
  expect(make(gl, NODES)).toEqual(NODES);
  expect(make(gl, EDGES)).toEqual(EDGES);
  expect(told).toEqual([
    `begin ${NODES.join(" + ")}`,
    `begin ${EDGES.join(" + ")}`,
    `wait for ${NODES.join(" + ")}`,
    `wait for ${EDGES.join(" + ")}`,
  ]);
});

test.each([
  ["that nobody has begun", [EDGES], [NODES]],
  ["that is made once more", [NODES], [NODES, NODES]],
  [
    "that shares a part with one that was begun",
    [NODES, EDGES],
    [[NODES[0], EDGES[1]] as const],
  ],
])("a program %s is made as well", (_, begun, wanted) => {
  const { gl } = context();
  beginAll(gl, makeAll(begun));
  expect(wanted.map((sources) => make(gl, sources))).toEqual(wanted);
});

test("a program that is made twice is another one each time", () => {
  const { gl } = context();
  beginAll(gl, makeAll([NODES]));
  expect(make(gl, NODES)).not.toBe(make(gl, NODES));
});

test("at the end the context is as it was: a part that is wrong is told of at once", () => {
  const { gl, told } = context();
  const before = Object.keys(gl);
  const end = beginAll(gl, makeAll([NODES]));
  make(gl, NODES);
  end();
  expect(Object.keys(gl)).toEqual(before);
  told.length = 0;
  make(gl, NODES);
  expect(told[0]).toBe(`wait for ${NODES[0]}`);
});

test("where what would be made cannot be told, all is made as well, only later", () => {
  const { gl } = context();
  beginAll(gl, (it) => {
    make(it, NODES);
    throw new Error("Something is asked of the context that it cannot tell");
  });
  expect(make(gl, NODES)).toEqual(NODES);
  expect(make(gl, EDGES)).toEqual(EDGES);
});

// The library may come to do so, and a program with the parts of another would draw something else without a word
test.each<[string, (gl: WebGL2RenderingContext) => string[][]]>([
  [
    "all parts are made before the first program",
    (gl) =>
      [NODES, EDGES]
        .map((sources) => shadersOf(gl, sources))
        .map((shaders) => linked(gl, gl.createProgram(), shaders)),
  ],
  [
    "each program is there before its parts",
    (gl) =>
      [NODES, EDGES].map((sources) => {
        const program = gl.createProgram();
        return linked(gl, program, shadersOf(gl, sources));
      }),
  ],
  [
    "all programs and their parts are there before one is put together",
    (gl) =>
      [NODES, EDGES]
        .map((sources) => [gl.createProgram(), shadersOf(gl, sources)] as const)
        .map(([program, shaders]) => linked(gl, program, shaders)),
  ],
])("where %s each has its own parts", (_, makeThem) => {
  const { gl } = context();
  beginAll(gl, makeAll([NODES, EDGES]));
  expect(makeThem(gl)).toEqual([NODES, EDGES]);
});

test("a program whose pixels are given before its vertices is begun as well", () => {
  const { gl, told } = context();
  const turned: Sources = [NODES[1], NODES[0]];
  beginAll(gl, makeAll([turned]));
  expect(make(gl, turned)).toEqual(turned);
  expect(told).toHaveLength(2);
});
