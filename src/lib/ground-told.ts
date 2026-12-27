// Tells of the ground of an element that has the drawing's surface, for which there is no event.
import type { Attachment } from "svelte/attachments";
import { groundIn, type Ground } from "./ground.js";

/** For an element of the package that nobody sees: at first, and each time that its colours are others */
export const followGround =
  (told: (ground: Ground) => void): Attachment<HTMLElement> =>
  (element) => {
    // Before all rules of the page, as those that stop transitions while its scheme changes
    element.style.setProperty(
      "transition",
      "color 1ms, background-color 1ms",
      "important",
    );
    const ground = groundIn(element);
    const tell = () => {
      told(ground());
    };
    element.addEventListener("transitionrun", tell);
    // Of what is not shown there are no transitions: once it is, it has a size
    const shown =
      "ResizeObserver" in window ? new ResizeObserver(tell) : undefined;
    shown?.observe(element);
    tell();
    return () => {
      element.removeEventListener("transitionrun", tell);
      shown?.disconnect();
    };
  };
