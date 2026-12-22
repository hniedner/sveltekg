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
    "selector-class-pattern": "^skg(-[a-z]+)*$",
    "declaration-no-important": true,
    "max-nesting-depth": 0,
    // The tokens are the application's: read with a default, never set
    "property-disallowed-list": ["/^--/"],
    "declaration-property-value-allowed-list": {
      "/color$/": [COLOUR],
      "/^(background|border|outline)$/": [
        /var\(\s*--skg-[a-z-]+,[\s\S]+\)/,
        /^(0|none)$/,
      ],
    },
    // Nothing the stylesheet loads, and no layer that would put it below an application's own reset
    "function-disallowed-list": ["/^(url|image-set|src)$/i"],
    "at-rule-disallowed-list": ["import", "layer", "property"],
  },
};
