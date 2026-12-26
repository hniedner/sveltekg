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

/**
 * To be called before the page changes. If the focus is in this element, in a shadow root too, and is lost with the
 * change, what had it gets it back; where that is gone `to` gives it to something else. Where that goes at once as well, as
 * with another change right after this one, the view has it. Never the summary of the text: the next key, which may be on
 * its way, would close it
 */
export function passFocusOn(
  element: HTMLElement,
  to: (element: HTMLElement) => void = lend,
): void {
  const { activeElement } = element.getRootNode() as Document | ShadowRoot;
  if (!activeElement || !element.contains(activeElement)) return;
  const view = element.closest<HTMLElement>(".skg");
  void tick().then(() => {
    if (!isFocusLost()) return;
    // It may only have been moved
    (activeElement as HTMLElement).focus({ preventScroll: true });
    if (isFocusLost()) to(element);
    if (view && isFocusLost()) lend(view);
  });
}
