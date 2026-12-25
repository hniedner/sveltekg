---
"@coding_doc/sveltekg": patch
---

A menu that changed while it was open could run another item than the one that was pressed or had the focus, such as "Delete" in place of "Rename"; and the search could choose another node than the one that was pressed. What is pressed or has the focus now stays what it was. Where that item goes, the menu itself has the focus, and Enter chooses nothing. A finger that rests on an edge that goes meanwhile asks for no menu, and the button on the current node names none that is hidden, also while the browser has taken the drawing away.
