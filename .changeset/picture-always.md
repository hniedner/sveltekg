---
"@coding_doc/sveltekg": patch
---

`toPng()` always ends. In rare cases Chromium never answers when it is asked for a picture, and the promise stayed open: now the picture is written another way after ten seconds.

What changes for you: nothing.
