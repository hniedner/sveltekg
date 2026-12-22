// ForceAtlas2 and noverlap with the types they have at run time. They are CommonJS modules, whose declarations put the
// function under `default`; Node and the bundlers do not.
import forceAtlas2Module from "graphology-layout-forceatlas2";
import noverlapModule from "graphology-layout-noverlap";

export const forceAtlas2 =
  forceAtlas2Module as unknown as typeof forceAtlas2Module.default;
export const noverlap =
  noverlapModule as unknown as typeof noverlapModule.default;
