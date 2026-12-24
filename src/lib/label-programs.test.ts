import { expect, test } from "vitest";
import { labelsLater } from "./label-programs.ts";

interface Info {
  readonly gl?: unknown;
  readonly program?: string;
}

// As the drawing library has it: whoever draws has two programs, which are made with it, and draws with both
function library() {
  const made: string[] = [];
  const drawn: (string | undefined)[] = [];
  class Program {
    normalProgram: Info;
    pickProgram: Info;
    constructor(gl: object) {
      this.normalProgram = this.getProgramInfo("normal", gl);
      this.pickProgram = this.getProgramInfo("pick", gl);
    }
    getProgramInfo(name: string, gl: object): Info {
      const program = `${name} of ${this.constructor.name}`;
      made.push(program);
      return { gl, program };
    }
    render(): void {
      drawn.push(this.normalProgram.program, this.pickProgram.program);
    }
  }
  class Nodes extends Program {}
  class Labels extends Program {
    processLabel(): void {}
  }
  class Backdrops extends Program {
    processBackdrop(): void {}
  }
  class Grounds extends Program {
    processLabelBackground(): void {}
  }
  return { Program, Nodes, all: [Labels, Backdrops, Grounds], made, drawn };
}

const gl = {};
const of = (name: string) => [`normal of ${name}`, `pick of ${name}`];

test("programs of labels are not made with the drawing, those of nodes are", () => {
  const { Program, Nodes, all, made } = library();
  const nodes = labelsLater(Program.prototype, () => {
    all.forEach((Labels) => new Labels(gl));
    return new Nodes(gl);
  });
  expect(nodes).toBeInstanceOf(Nodes);
  expect(made).toEqual(of("Nodes"));
});

test("where labels are drawn all the same, their programs are made then, and once", () => {
  const { Program, all, made, drawn } = library();
  const [labels] = labelsLater(Program.prototype, () =>
    all.map((Labels) => new Labels(gl)),
  );
  labels.render();
  labels.render();
  expect(drawn).toEqual([...of("Labels"), ...of("Labels")]);
  expect([...made].sort()).toEqual(of("Labels"));
});

test("labels that were never drawn can be taken away, for which the library asks for their context", () => {
  const { Program, all } = library();
  const [labels] = labelsLater(Program.prototype, () =>
    all.map((Labels) => new Labels(gl)),
  );
  expect(labels.normalProgram.gl).toBe(gl);
  expect(labels.pickProgram.gl).toBe(gl);
});

test.each([
  ["afterwards", () => undefined],
  [
    "after a drawing that could not be made",
    () => {
      throw new Error("no context");
    },
  ],
])("%s the library makes all of its programs again", (_, make) => {
  const { Program, all, made } = library();
  try {
    labelsLater(Program.prototype, make);
  } catch {
    // What is told of it is for who asked for the drawing
  }
  new all[0](gl);
  expect(made).toEqual(of("Labels"));
});

test("a library that makes its programs in another way makes them as ever", () => {
  expect(labelsLater({}, () => "drawing")).toBe("drawing");
});
