/** How a node was clicked */
export interface NodeClick {
  /** With Ctrl, Cmd or Shift held, which adds to a selection */
  readonly additive: boolean;
}

export const nodeClick = ({
  ctrlKey,
  metaKey,
  shiftKey,
}: MouseEvent | TouchEvent): NodeClick => ({
  additive: ctrlKey || metaKey || shiftKey,
});
