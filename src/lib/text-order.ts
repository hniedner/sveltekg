// Marks in a name that say which way a part of it is read.

const MARKS = /[\u202A-\u202E\u2066-\u2069]/g;
// By what each part that is opened ends (UAX 9): a part of its own, or one that is only turned
const OWN_END = "\u2069";
const TURNED_END = "\u202C";
const endOf = (mark: string) => (mark >= "\u2066" ? OWN_END : TURNED_END);
const isEnd = (mark: string) => mark === OWN_END || mark === TURNED_END;

// Whether each part ends in the name, in which it begins, and none crosses another
function areWhole(marks: readonly string[]): boolean {
  const open: string[] = [];
  for (const mark of marks) {
    if (!isEnd(mark)) open.push(endOf(mark));
    else if (open.pop() !== mark) return false;
  }
  return open.length === 0;
}

/**
 * A name whose marks turn nothing but itself: one that ends a part it has not begun, or leaves one open, would turn what
 * stands beside it too, so that a relation reads the wrong way round. It is written without any then
 */
export function inOrder(text: string): string {
  const marks = text.match(MARKS);
  return !marks || areWhole(marks) ? text : text.replace(MARKS, "");
}
