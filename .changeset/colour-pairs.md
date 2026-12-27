---
"@coding_doc/sveltekg": minor
---

A colour can be a pair, `{ light: "#1d4ed8", dark: "#93c5fd" }`, wherever a style takes one: for all, by type, in a rule, at an end of a scale, in `states`, and in what `nodeStyle` and `edgeStyle` answer. Which one is drawn goes by what the drawing stands on, also when that changes while the graph is there, and the legend and the map follow.

What changes for you:

- **A drawing that lets the page through,** as with `--skg-drawing: transparent`, is taken for dark where its labels are light. Until now edges, and nodes that are hovered or muted, looked there as on a light page, and were hard to see on a dark one.
- **A drawing of a middle grey or of a strong colour,** as `#7a7a7a` or `#3b82f6`, is now taken for light where black is read better on it than white, by the contrast of WCAG. Until now it was taken for dark by its brightness: edges that you give no colour, and nodes that are hovered or muted, change there from light to dark ones. So does a thin dark one over a light page, as `rgba(0, 0, 0, 0.3)`. White, `#181818` and what is near them are judged as before.
- **In TypeScript** `color` and `borderColor` of `NodeStyle` and `color` of `EdgeStyle` have the new type `GraphColor`, a text or a pair. Who gives styles notices nothing. Who reads a colour out of a `NodeStyle` of their own gets a type error, and says there which of the two is meant.
