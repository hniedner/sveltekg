// Tells of the ground of the drawing's surface, for which there is no event.
import type { Attachment } from "svelte/attachments";
import { groundIn, type Ground } from "./ground.js";

/**
 * For an element of the package that nobody sees, with the surface's colours, and one in it that inherits them: at first,
 * and each time that they are others
 */
export const followGround =
  (told: (ground: Ground) => void): Attachment<HTMLElement> =>
  (element) => {
    // The one in it hears by its transitions, in which it still has the colours from before: they are read of the other,
    // which has none. Both before all rules of the page, as those that stop transitions while its scheme changes
    const inner = element.firstElementChild as HTMLElement;
    const lasting = "color 1ms, background-color 1ms";
    element.style.setProperty("transition", "none", "important");
    inner.style.setProperty("transition", lasting, "important");
    const ground = groundIn(element);
    const tell = () => {
      told(ground());
    };
    inner.addEventListener("transitionrun", tell);
    // What is not shown has no transitions: once it is, what holds it comes into sight. The element itself may stand
    // elsewhere, in a corner that is out of sight
    const sight =
      "IntersectionObserver" in window
        ? new IntersectionObserver(tell)
        : undefined;
    sight?.observe(element.parentElement!);
    tell();
    return () => {
      inner.removeEventListener("transitionrun", tell);
      sight?.disconnect();
    };
  };
