// The focus where what holds it goes: a browser leaves it on nothing, and the next Tab begins at the top of the page.
import { tick } from "svelte";

/** Whether nothing on the page has it */
export const isFocusLost = (): boolean =>
  document.activeElement === document.body;

// To an element that has none of its own, and that a press does not give it to either. It keeps it while the window has none
export function lend(element: HTMLElement): void {
  element.tabIndex = -1;
  const leave = () => {
    const { activeElement } = element.getRootNode() as Document | ShadowRoot;
    if (activeElement === element) return;
    element.removeAttribute("tabindex");
    element.removeEventListener("blur", leave);
  };
  element.addEventListener("blur", leave);
  element.focus();
}

/** Gives it to what is left of a view: to the summary of its text, or where there is no text to the view, which says why */
export function focusView(view: HTMLElement): void {
  const summary = view.querySelector<HTMLElement>(".skg-text > summary");
  if (summary) summary.focus();
  else lend(view);
}

/**
 * To be called before the page changes. If the focus is in this element, in a shadow root too, and is lost with the
 * change, what had it gets it back; where that is gone `to` is called with it, to give it to something else: in a view to what is left of that
 */
export function passFocusOn(
  element: HTMLElement,
  to: (from: Element) => void = () => focusView(element),
): void {
  const { activeElement } = element.getRootNode() as Document | ShadowRoot;
  if (!activeElement || !element.contains(activeElement)) return;
  void tick().then(() => {
    if (!isFocusLost()) return;
    // It may only have been moved
    (activeElement as HTMLElement).focus({ preventScroll: true });
    if (isFocusLost()) to(activeElement);
  });
}
