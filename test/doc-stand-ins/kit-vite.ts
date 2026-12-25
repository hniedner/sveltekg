// A STAND-IN for @sveltejs/kit/vite, which this package does not depend on: it keeps what it is given, typed as far as
// the guide's configuration goes (SvelteKit 3: the options of the kit are those of the plugin).
type Source = "self" | "unsafe-hashes" | `sha256-${string}`;

export interface Config {
  adapter?: { name: string };
  csp?: {
    directives?: Partial<
      Record<
        "default-src" | "script-src" | "style-src" | "style-src-attr",
        Source[]
      >
    >;
  };
}

export const sveltekit = (config: Config): { config: Config } => ({ config });

// The style of the element that tells of a new route, as SvelteKit 3.7.0 has it (src/runtime/components/root.svelte)
export const ANNOUNCER_STYLE =
  "position: absolute; left: 0; top: 0; clip: rect(0 0 0 0); clip-path: inset(50%); overflow: hidden; white-space: nowrap; width: 1px; height: 1px";
