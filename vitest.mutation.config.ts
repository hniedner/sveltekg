import { mergeConfig } from "vitest/config";
import base from "./vitest.config.ts";

// The unit tests under StrykerJS (stryker.config.mjs), whose instrumented code is several times slower
export default mergeConfig(base, { test: { testTimeout: 60_000 } });
