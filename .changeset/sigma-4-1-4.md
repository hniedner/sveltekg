---
"@coding_doc/sveltekg": patch
---

A colour written in capitals, as `RGB(255, 0, 0)`, is drawn as what it is. The styles take it, but until now it was drawn black.

After two fingers have zoomed the view, the one that stays on it moves the view on. Until now it did nothing until it was lifted. With `gestures="shared"` it still does nothing.

What changes for you: nothing to do. Both come with sigma 4.1.4, the drawing library, which this version brings. An update of your other packages does not bring it to 0.2.1, which names sigma 4.1.2 exactly: until you update, write such colours as `rgb(255, 0, 0)` or `#ff0000`.
