import js from "@eslint/js";
import globals from "globals";
export default [
  { ignores: ["node_modules/**", "src/vendor/**", "data/**"] },
  js.configs.recommended,
  { files: ["src/**/*.js", "c/**/*.js", "sw.js"], languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.browser, ...globals.serviceworker } } },
  { files: ["tests/**/*.mjs", "scripts/**/*.mjs", "eslint.config.mjs"], languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.node, ...globals.browser } } },
  { rules: { "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }], "no-empty": ["warn", { allowEmptyCatch: true }], "no-undef": "error", "eqeqeq": ["warn", "always", { null: "ignore" }], "no-eval": "error", "no-implied-eval": "error", "no-new-func": "error" } },
];
