---
"@coding_doc/sveltekg": patch
---

By default the border of a selected node is a darker amber on a light ground, `#d97706`, so that it stands out 3 to 1 from white. On a dark ground it is `#f59e0b` as before.

What changes for you: a selected node on a light page looks a little darker. To keep the old colour, give `states.node.selected.borderColor` as `#f59e0b` in `graphStyle`.
