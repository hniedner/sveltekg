---
"@coding_doc/sveltekg": patch
---

`toPng()` no longer stays open where the browser does not answer. In rare cases Chromium was asked for a picture and it never came: now the picture is written another way after ten seconds, or later for one of more than 24 million pixels.

What changes for you: nothing.
