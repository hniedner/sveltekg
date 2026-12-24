---
"@coding_doc/sveltekg": minor
---

On a page whose `color-scheme` is dark the drawing now turns dark by itself, with its labels, the overview map, the legend's samples and the PNG picture, and it follows when the scheme changes. Before, it stayed white until the application set `--skg-drawing` and `--skg-label`. To keep it light on a dark page set `--skg-drawing: #ffffff`; colours that you give in `graphStyle`, `nodeStyle` or `edgeStyle` stay as they are, so see that they show on a dark surface too. Nothing changes on a light page or one that sets no `color-scheme`. When a token changes its colour the labels now take it at once.
