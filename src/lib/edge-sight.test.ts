// When the drawing is told that the graph is seen another way: on another ground, or another colour of the page.
import { expect, test } from "vitest";
import { followSight, type Sight } from "./edge-look.ts";

function followed(label: string, drawing: string) {
  const element = document.createElement("div");
  Object.assign(element.style, { color: label, backgroundColor: drawing });
  document.body.append(element);
  const told: Sight[] = [];
  const ask = followSight(
    element,
    () => 1,
    (sight) => void told.push(sight),
  );
  ask();
  return { element, ask, told };
}

test("a graph on a dark page is told of as such from the start", () => {
  const { told } = followed("rgb(240, 240, 240)", "rgb(10, 10, 10)");
  expect(told.map(({ ground }) => ground)).toEqual(["dark"]);
});

test("another colour of the page is taken up, on the same ground", () => {
  const { element, ask, told } = followed("rgb(0, 0, 0)", "rgb(255, 255, 255)");
  ask();
  expect(told).toEqual([]);
  element.style.backgroundColor = "rgb(250, 240, 230)";
  ask();
  ask();
  expect(told.map(({ surface }) => surface)).toEqual([[250, 240, 230]]);
});
