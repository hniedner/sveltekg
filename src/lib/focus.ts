// The focus where what holds it goes: a browser leaves it on nothing, and the next Tab begins at the top of the page.
import { tick } from "svelte";

/** Whether nothing on the page has it */
export const isFocusLost = (): boolean =>
  document.activeElement === document.body;

/**
 * To be called before the page changes. If the focus is in this element, in a shadow root too, and is lost with the
 * change, `to` is called with what had it, to give it to something else
 */
export function passFocusOn(
  element: HTMLElement | undefined,
  to: (from: Element) => void,
): void {
  if (!element) return;
  const { activeElement } = element.getRootNode() as Document | ShadowRoot;
  if (!activeElement || !element.contains(activeElement)) return;
  void tick().then(() => {
    if (isFocusLost()) to(activeElement);
  });
}

/** Gives it to an element that has none of its own, and that a press does not give it to either */
export function focusOn(element: HTMLElement | undefined): void {
  if (!element) return;
  element.tabIndex = -1;
  const leave = () => element.removeAttribute("tabindex");
  element.addEventListener("blur", leave, { once: true });
  element.focus();
}
