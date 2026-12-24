// Sigma makes the programs of its own labels with every drawing, and the package has it draw none. They are more than half
// of all, and a graph is seen later for them. It makes those of labels of edges when they are first drawn, and so it does
// here with those of nodes.
//
// The one inner way this rests on (sigma 4.1.2): whatever draws asks its method `getProgramInfo` for its programs. Where a
// later sigma has other names, it makes them all as ever, only later, and site/browser/label-programs.spec.ts fails.

interface Program {
  getProgramInfo?: (this: Program, name: string, ...rest: unknown[]) => object;
  render?: (this: Program, ...how: unknown[]) => void;
}

const FIELDS: Readonly<Record<string, string>> = {
  normal: "normalProgram",
  pick: "pickProgram",
};
// What draws labels of nodes, and what lies behind them, has one of these
const LABELS = ["processLabel", "processBackdrop", "processLabelBackground"];

const isPutOff = (program: Program, name: string) =>
  name in FIELDS && LABELS.some((method) => method in program);

/** Has programs of labels made when they are first drawn, for what `make` makes. `sigmas`: the prototype of its `Program` */
export function labelsLater<Made>(sigmas: object, make: () => Made): Made {
  const prototype: Program = sigmas;
  const own = prototype.getProgramInfo;
  if (!own) return make();
  prototype.getProgramInfo = function (name, gl, ...rest) {
    if (!isPutOff(this, name)) return own.call(this, name, gl, ...rest);
    const { render } = this;
    this.render = (...how) => {
      Object.assign(this, {
        render,
        [FIELDS[name]]: own.call(this, name, gl, ...rest),
      });
      this.render!(...how);
    };
    // All that it is asked for when labels that were never drawn are taken away
    return { gl };
  };
  try {
    return make();
  } finally {
    prototype.getProgramInfo = own;
  }
}
