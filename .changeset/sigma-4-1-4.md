---
"@coding_doc/sveltekg": patch
---

A colour written in capitals, as `RGB(255, 0, 0)`, is drawn as what it is. The styles take it, but until now it was drawn black.

What changes for you: nothing, if your colours were drawn as you meant them. The repair is in sigma 4.1.4, the drawing library, which comes with this version. An update of your other packages does not bring it to 0.2.1, which names sigma 4.1.2 exactly: until you update, write `rgb(255, 0, 0)` or `#ff0000`.
