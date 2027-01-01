// An application of its own that installs the packed package, under the strict policy the README names. Nonce mode gives
// SvelteKit's own start script a fresh nonce for each response
import { shortShaders } from "@coding_doc/sveltekg/vite";
import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";

export default {
  plugins: [
    shortShaders(),
    sveltekit({
      adapter: adapter(),
      compilerOptions: { runes: true },
      csp: {
        mode: "nonce",
        directives: {
          "default-src": ["self"],
          "script-src": ["self"],
          "style-src": ["self"],
          // Of SvelteKit's own element that tells of a new route, by the hash of its style: nothing of the package's
          "style-src-attr": [
            "unsafe-hashes",
            "sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=",
          ],
        },
      },
    }),
  ],
};
