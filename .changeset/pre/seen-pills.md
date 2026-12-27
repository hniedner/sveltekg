---
"@coding_doc/sveltekg": minor
---

`labels="pills"` puts each name on a ground that is seen: a soft tint of its node's own colour with a fine border, tuned for light and for dark pages. Until now a pill had the colour of the drawing, so that only its outline was seen. The name of a node that is hovered, selected or current is turned round. The new tokens `--skg-pill` and `--skg-pill-text` give all pills a ground and letters of your own.

What changes for you: applications with `labels="pills"` look different, in `toPng` and in print too. The same nodes are named, and every name stands where it stood. With `plain` and `off` nothing changes. For pills in the colour of the drawing, as before, set `--skg-pill` to it and `--skg-pill-text` to that of your labels; the name of a node that is hovered, selected or current is turned round then too.
