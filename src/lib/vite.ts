// What an application's build may use of the package, in its Vite config.

// Where the library's own files are, whatever installed them
const SIGMA = /[\\/]node_modules[\\/]sigma[\\/].+\.esm\.js(?:\?|$)/;
// A text in double quotes, as sigma's build writes all of them. Of its CSS it says so in front
const TEXT = /(\/\*css\*\/)?"(?:\\.|[^"\\\n])*"/g;
// From a comment's two strokes up to the next line of the same text. Before them is a blank or the beginning of a line:
// in an address there is none
const COMMENT = /(\\n|^"| ) *\/\/(?:(?!\\n)(?:\\.|[^"\\]))*(?=\\n)/g;
const INDENT = /\\n(?: |\\n)+/g;

const shortened = (text: string, css: string | undefined): string =>
  css || !text.includes("\\n")
    ? text
    : text.replace(COMMENT, "$1").replace(INDENT, "\\n");

/** What Vite takes for a plugin */
export interface ShortShaders {
  readonly name: string;
  readonly apply: "build";
  readonly transform: {
    readonly filter: { readonly id: RegExp };
    handler(
      this: void,
      code: string,
      id: string,
    ): { code: string; map: null } | undefined;
  };
}

/**
 * A plugin for Vite that makes the drawing library sigma smaller in an application's build: it takes the comments and the
 * indents out of the programs that the graphics card runs, which no minifier does, as they are texts. They draw the same
 */
export const shortShaders = (): ShortShaders => ({
  name: "sveltekg:short-shaders",
  apply: "build",
  transform: {
    filter: { id: SIGMA },
    // Before 6.3 Vite knows no filter
    handler(code, id) {
      if (!SIGMA.test(id)) return undefined;
      const short = code.replace(TEXT, shortened);
      // Each line stays in its place, as a break within a text is none of the code
      return short === code ? undefined : { code: short, map: null };
    },
  },
});
