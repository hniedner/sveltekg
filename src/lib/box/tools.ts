// What the code that is loaded for boxes alone (sizer.ts) takes from the rest of the package. It is handed over and not
// imported there: a bundler puts each module that two parts import into a file of its own, and every page would load
// more files, each compressed by itself, for boxes it does not have (0.8 kB, measured).
import {
  BLACK,
  channelsOf,
  contrast,
  readOn,
  WHITE,
  written as writeColor,
} from "../colours.js";
import { givenOf, quiet } from "../data.js";
import { over, rgbOf } from "../ground.js";
import { shorten, written as writeText } from "../label-text.js";
import { offOf, spotAt, wholeOf } from "../names/spots.js";
import { own } from "../own.js";
import { hasColumn } from "../rules.js";
import { isNamed, kept, keptOr, read } from "../style-fields.js";

/** For whether what a look says of boxes can be used */
export const CHECKS = {
  ...{ givenOf, hasColumn, isNamed, kept, keptOr, own, quiet, read },
  writeText,
};
export type Checks = typeof CHECKS;

export const TOOLS = {
  ...CHECKS,
  ...{ BLACK, WHITE, channelsOf, contrast, readOn, writeColor },
  ...{ over, rgbOf, shorten },
  ...{ offOf, spotAt, wholeOf },
};
export type Tools = typeof TOOLS;
