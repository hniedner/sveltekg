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
  const names = (program: Program) => program.parts.join(" + ");
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    createShader: (kind: number) => ({ kind }),
    shaderSource: (shader: object, source: string) =>
      void sources.set(shader, source),
    compileShader: (shader: object) => void compiled.add(shader),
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
  return { gl: gl as unknown as WebGL2RenderingContext, told };
}

// As the drawing library makes one: each part is waited for, then the whole
function make(gl: WebGL2RenderingContext, sources: Sources) {
  const shaders = sources.map((source, i) => {
    const kind = i === 0 ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER;
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(`${source} is wrong`);
    return shader;
  });
  const program = gl.createProgram();
  shaders.forEach((shader) => gl.attachShader(program, shader));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error("The program is wrong");
  return (program as unknown as Program).parts;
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
  const end = beginAll(gl, makeAll([NODES]));
  make(gl, NODES);
  end();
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
