import { cleanup } from "@testing-library/svelte";
import { afterEach } from "vitest";

// jsdom lays nothing out and has no such methods; the server render's tests have no elements at all
if (typeof Element !== "undefined") {
  Element.prototype.scrollIntoView = () => undefined;
  // It does have the browser's rule that hides a popover until it is shown
  Object.assign(HTMLElement.prototype, {
    showPopover(this: HTMLElement) {
      this.style.display = "block";
    },
    hidePopover(this: HTMLElement) {
      this.style.display = "";
    },
  });
}

afterEach(() => cleanup());
