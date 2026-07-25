import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";

export default [
  {
    ignores: ["dist/**", "node_modules/**"],
  },
  js.configs.recommended,
  {
    // The extension itself: browser globals plus the WebExtension APIs.
    files: ["content.js", "popup.js"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "script",
      globals: {
        ...globals.browser,
        ...globals.webextensions,
      },
    },
    rules: {
      "no-console": "warn",
    },
  },
  {
    // Build and icon tooling: Node, ES modules.
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: globals.node,
    },
  },
  {
    // Tests: Node plus the jsdom/Playwright harness.
    files: ["test/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: {
        ...globals.node,
        // Callbacks handed to page.evaluate() are serialized and run in the
        // browser, so they legitimately reference DOM globals.
        ...globals.browser,
      },
    },
  },
  prettier,
];
