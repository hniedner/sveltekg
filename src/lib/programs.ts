// The programs that the drawing library has the graphics card run. It has the browser make one after the other and waits
// for each part, which takes longer than all else until a small graph is seen. Begun all at once they are made side by
// side.
//
// This rests on inner ways of sigma 4.1.2: that its generators need nothing of a context but functions, that they give the
// vertices of a program and then its pixels, and that they give the same again when sigma makes its own. Where a later one
// asks for more, or for other programs, they are made as ever, only later; one that gave the pixels first would have no
// drawing. site/browser/programs.spec.ts fails in each of these cases.

type Gl = WebGL2RenderingContext;
/** The two parts that a program is made of: where things are, and how they look */
type Sources = readonly [vertices: string, pixels: string];

// Stands in for whatever a context gives
const something = () => ({});

// A context that makes nothing: it tells what programs would be made of, each as soon as that is known
function listening(told: (sources: Sources) => void): Gl {
  let vertices: string | undefined;
  // The parts of a program are given one after the other
  const shaderSource = (_: WebGLShader, source: string) => {
    if (vertices !== undefined) told([vertices, source]);
    vertices = vertices === undefined ? source : undefined;
  };
  return new Proxy({} as Gl, {
    get: (_, name) => (name === "shaderSource" ? shaderSource : something),
  });
}

function begin(gl: Gl, sources: Sources): WebGLProgram {
  const program = gl.createProgram();
  [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((kind, i) => {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, sources[i]);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  });
  gl.linkProgram(program);
  return program;
}

const nameOf = (sources: readonly string[]) => sources.join("\n");

/**
 * Begins the programs that `make` makes in a context. Until what it returns is called, who makes one of them in this
 * context, both parts first and then the whole, is given the one that is begun. Any other is made as ever. Whether a part
 * is wrong is then told with the whole: to ask for it would be to wait
 */
export function beginAll(gl: Gl, make: (gl: Gl) => void): () => void {
  const begun = new Map<string, WebGLProgram>();
  try {
    make(
      listening((sources) => begun.set(nameOf(sources), begin(gl, sources))),
    );
  } catch {
    // It asks for more of a context than can be made up: what is not begun is made as ever
  }
  const own = {
    shaderSource: gl.shaderSource.bind(gl),
    compileShader: gl.compileShader.bind(gl),
    getShaderParameter: gl.getShaderParameter.bind(gl),
    createProgram: gl.createProgram.bind(gl),
    attachShader: gl.attachShader.bind(gl),
    linkProgram: gl.linkProgram.bind(gl),
  };
  const given = new Set<WebGLProgram>();
  // Of the last two parts
  let sources: string[] = [];
  const instead: typeof own = {
    shaderSource(shader, source) {
      sources = [...sources.slice(-1), source];
      own.shaderSource(shader, source);
    },
    // Once it is known that its program is not begun
    compileShader: () => undefined,
    getShaderParameter: () => true,
    createProgram() {
      const name = nameOf(sources);
      const program = begun.get(name);
      if (!program) return own.createProgram();
      begun.delete(name);
      given.add(program);
      return program;
    },
    attachShader(program, shader) {
      if (given.has(program)) return;
      own.compileShader(shader);
      own.attachShader(program, shader);
    },
    linkProgram(program) {
      if (!given.has(program)) own.linkProgram(program);
    },
  };
  Object.assign(gl, instead);
  return () => void Object.assign(gl, own);
}
