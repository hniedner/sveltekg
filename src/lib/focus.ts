// The focus where what holds it goes: a browser leaves it on nothing, and the next Tab begins at the top of the page.
import { tick } from "svelte";

/** Whether nothing on the page has it */
export const isFocusLost = (): boolean =>
  document.activeElement === document.body;

const ACTS: ReadonlySet<string> = new Set(["Enter", " "]);
/** Whether a button takes this key for a click */
export const isAct = ({ key }: KeyboardEvent): boolean => ACTS.has(key);

/**
 * To an element that is no button, and that a press does not give it to. It keeps it while the window has none. Enter and
 * Space do nothing there, where a browser would scroll the page: they may have been on their way to what has gone
 */
export function lend(element: HTMLElement): void {
  const active = () =>
    (element.getRootNode() as Document | ShadowRoot).activeElement;
  if (active() === element) return;
  const index = element.getAttribute("tabindex");
  element.tabIndex = -1;
  const rest = (event: KeyboardEvent) => {
    if (event.target === element && isAct(event)) event.preventDefault();
  };
  const leave = () => {
    if (active() === element) return;
    if (index === null) element.removeAttribute("tabindex");
    element.removeEventListener("blur", leave);
    element.removeEventListener("keydown", rest);
  };
  element.addEventListener("blur", leave);
  element.addEventListener("keydown", rest);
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
