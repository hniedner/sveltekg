---
"@coding_doc/sveltekg": minor
---

The names before the first release: messages types are called by component (`GraphViewMessages`, `GraphLegendMessages`, `GraphLayoutChooserMessages`, `GraphSearchMessages`), and the props of each component are exported (`GraphViewProps` and so on). The legend's `labels` and `hidden` have the keys `node` and `edge`. The message for the button that shows the whole graph is `fit`. `onnodedblclick` gets the click too. `GraphLayoutChooser` may be without a layout. A message that is missing or blank leaves the default in place.
