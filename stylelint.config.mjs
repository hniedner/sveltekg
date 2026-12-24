// What an application may count on in the package's stylesheet (docs/decisions/001-quality-tooling.md). Stock rules only.
const COLOUR =
  /^(var\(\s*--skg-[a-z-]+,[\s\S]+\)|transparent|inherit|currentcolor)$/i;

export default {
  // No comment in the stylesheet can switch a rule off
  ignoreDisables: true,
  rules: {
    // An application's single class after this stylesheet wins, but for a state such as :hover
    "selector-max-specificity": "0,2,0",
    "selector-max-class": 1,
    "selector-max-type": 0,
    "selector-class-pattern": "^skg(-[a-z]+)*$",
    "declaration-no-important": true,
    "max-nesting-depth": 0,
    // The tokens are the application's: read with a default, never set. --skg-own-* are the stylesheet's
    "property-disallowed-list": [
      "/^--(?!skg-own-)/",
      // They may hold a colour that the rule below does not read
      "/^(fill|stroke|background-image|box-shadow|text-shadow|text-decoration|column-rule|background)$/",
    ],
    "declaration-property-value-allowed-list": {
      "/color$/": [COLOUR],
      "/^(outline|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?)$/":
        [
          /^[\d.]+\w*\s+(solid|dashed|dotted)\s+var\(\s*--skg-[a-z-]+,[\s\S]+\)$/,
          /^(0|none)$/,
        ],
    },
    // Nothing the stylesheet loads, and no layer that would put it below an application's own reset
    "function-disallowed-list": ["/^(url|image-set|src)$/i"],
    "at-rule-disallowed-list": ["import", "layer"],
  },
};
