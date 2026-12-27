// An import of `<file>?highlight` (highlight.ts): the file's tokens in order, each `[text, class]`, a line break
// `["\n"]`; joined, they are the file's text
declare module "*?highlight" {
  const code: { tokens: [string, string?][] };
  export default code;
}

// Set by vite.config.ts from the package's manifest
declare const PACKAGE: string;
declare const REPOSITORY: string;
declare const SENTENCE: string;
