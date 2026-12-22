import { cleanup } from "@testing-library/svelte";
import { afterEach } from "vitest";

// jsdom lays nothing out and has no such method; the server render's tests have no elements at all
if (typeof Element !== "undefined")
  Element.prototype.scrollIntoView = () => undefined;

afterEach(() => cleanup());
