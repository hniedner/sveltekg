---
paths:
  - "**/*.svelte"
  - "**/*.svelte.ts"
  - "**/*.css"
---

# Svelte 5

- The yardstick is the official practice: https://svelte.dev/docs/svelte/best-practices. A departure is recorded
  with its reason and is the owner's decision.
- Runes only; no legacy Svelte syntax.
- Before designing a feature, study how vetted open implementations and the ARIA Authoring Practices solve it.
- Logic lives in `.ts` and `.svelte.ts` files; markup stays thin, so tests reach it.
- Nothing may need an inline style, an inline script, `eval` or a `blob:` source; text renders as text.
- Styling is the package's one stylesheet: `skg-*` classes and `--skg-*` tokens, no framework's utility classes.
