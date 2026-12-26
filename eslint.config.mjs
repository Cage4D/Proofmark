import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

/** Everything except the web app, which has its own config with the Next.js rules. */
export default tseslint.config(
  {
    ignores: ["**/node_modules/**", "**/dist/**", "**/target/**", "apps/web/**", "docs/**", "art/**", "audit/**", "submission/**", "packages/shared/src/openapi.ts"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      eqeqeq: ["error", "smart"],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // A promise nobody waits for hides its failure, so say so with `void` or await it.
    files: ["apps/api/src/**/*.ts", "packages/*/src/**/*.ts"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
    },
  },
);
