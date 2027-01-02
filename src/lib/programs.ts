// The programs that sigma has the graphics card run. It has the browser make one after the other and waits for each part,
// which takes longer than all else until a small graph is seen. Begun all at once they are made side by side, where the
// browser can do that.
//
// This rests on inner ways of sigma 4.1.2: its generators give the same sources again when it makes its own programs, and
// between the parts of a program and the whole it says nothing more of it. Where a later one makes other programs, or makes
// them in another order, they are made as ever, only later, and site/browser/programs.spec.ts fails. One that says more, as
// where an attribute is, would draw wrongly without an error: so package.json names one version of it.

type Gl = WebGL2RenderingContext;
/** A part of a program: where things are, or how they look */
interface Part {
  readonly kind: number;
  readonly source: string;
}

/**
 * Has all programs of a context read textures as exactly as they were written. Sigma keeps in them where the nodes stand,
 * and does not say how exactly that is to be read: the language then allows the least, and where a browser takes that, as
 * WebKit does on Linux, boxes stand some pixels beside their text in a graph that is thousands of pixels high
 */
export function readExactly(gl: Gl): void {
  const own = gl.shaderSource.bind(gl);
  gl.shaderSource = (shader, source) => {
    // Only the version may come before it
    const exact = "$&precision highp sampler2D;\n";
    own(shader, source.replace(/^\s*#version 300 es\s*?\n/, exact));
  };
}

// A context that makes nothing: it tells what programs would be made of, each as soon as that is known
function listening(gl: Gl, told: (parts: Part[]) => void): Gl {
  let parts: Part[] = [];
  const instead = {
    createShader: (kind: number) => ({ kind }),
    shaderSource({ kind }: Part, source: string) {
      parts.push({ kind, source });
      if (parts.length < 2) return;
      told(parts);
      parts = [];
    },
  };
  // Stands in for whatever a context makes
  const something = () => ({});
  return new Proxy(gl, {
    get(_, name) {
      const given: unknown = Reflect.get(gl, name);
      if (typeof given !== "function") return given;
      return (Reflect.get(instead, name) as unknown) ?? something;
    },
  });
}

function begin(gl: Gl, parts: readonly Part[]): WebGLProgram {
  const program = gl.createProgram();
  for (const { kind, source } of parts) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

const nameOf = (sources: readonly string[]) => sources.join("\n");

// By their sources
function begunFor(gl: Gl, make: (gl: Gl) => void) {
  const begun = new Map<string, WebGLProgram>();
  try {
    make(
      listening(gl, (parts) =>
        begun.set(nameOf(parts.map(({ source }) => source)), begin(gl, parts)),
      ),
    );
  } catch {
    // It asks for more of a context than can be made up: what is not begun is made as ever
  }
  return begun;
}

/**
 * Begins the programs that `make` makes in a context. Until what it returns is called, who makes one of them in this
 * context, both parts first and then the whole, is given the one that is begun. Any other is made as ever. Whether a part
 * is wrong is then told with the whole: to ask for it would be to wait
 */
export function beginAll(gl: Gl, make: (gl: Gl) => void): () => void {
  const begun = begunFor(gl, make);
  const own = {
    shaderSource: gl.shaderSource.bind(gl),
    compileShader: gl.compileShader.bind(gl),
    getShaderParameter: gl.getShaderParameter.bind(gl),
    createProgram: gl.createProgram.bind(gl),
    attachShader: gl.attachShader.bind(gl),
    linkProgram: gl.linkProgram.bind(gl),
  };
  const given = new Set<WebGLProgram>();
  // Of the parts that no program has taken yet: only where there are two it is known whose they are
  let sources: string[] = [];
  const instead: typeof own = {
    shaderSource(shader, source) {
      sources.push(source);
      own.shaderSource(shader, source);
    },
    // Once it is known that its program is not begun
    compileShader: () => undefined,
    getShaderParameter: () => true,
    createProgram() {
      const name = nameOf(sources);
      // Whose parts are whose is not known in another order than sigma's: nothing more is given then
      if (sources.length !== 2) begun.clear();
      const program = begun.get(name);
      sources = [];
      if (!program) return own.createProgram();
      begun.delete(name);
      given.add(program);
      return program;
    },
    attachShader(program, shader) {
      sources = [];
      if (given.has(program)) return;
      own.compileShader(shader);
      own.attachShader(program, shader);
    },
    linkProgram(program) {
      if (!given.has(program)) own.linkProgram(program);
    },
  };
  const before = { ...gl };
  Object.assign(gl, instead);
  return () => {
    Object.keys(own).forEach((name) => Reflect.deleteProperty(gl, name));
    Object.assign(gl, before);
  };
}
