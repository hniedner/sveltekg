// The repository's address is package.json's: when it moves, what still names the old one fails here
import { expect, test } from "vitest";
import { textOf } from "../../test/doc-blocks.ts";

const { repository, bugs } = JSON.parse(textOf("package.json")) as {
  repository: { url: string };
  bugs: string;
};
const PLACE = repository.url.replace(
  /^git\+https:\/\/github\.com\/|\.git$/g,
  "",
);
// Of this repository, wherever it is: another one of the same owner's is another matter
const ADDRESS =
  /(?:github\.com|raw\.githubusercontent\.com)\/([\w-]+\/sveltekg)\b/g;

test.each([
  ["README.md", textOf("README.md")],
  ["docs/guide.md", textOf("docs/guide.md")],
  ["the address for issues", bugs],
])("%s names no other place of the repository than package.json", (_, text) => {
  expect(PLACE).toMatch(/^[\w-]+\/sveltekg$/);
  const places = Array.from(text.matchAll(ADDRESS), ([, place]) => place);
  expect(places.filter((place) => place !== PLACE)).toEqual([]);
});

test("README.md links to the repository", () => {
  expect(textOf("README.md")).toContain(`https://github.com/${PLACE}/`);
});
