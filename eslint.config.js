import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const HTML_SINK_MESSAGE = "Text from OpenAlex must reach the page as text nodes, never as HTML.";

export default defineConfig(
  globalIgnores(["dist/", "playwright-report/", "test-results/", ".venv/", ".superpowers/"]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "no-restricted-properties": [
        "error",
        ...["innerHTML", "outerHTML", "insertAdjacentHTML", "setHTMLUnsafe"].map((property) => ({
          property,
          message: HTML_SINK_MESSAGE,
        })),
        { object: "document", property: "write", message: HTML_SINK_MESSAGE },
      ],
    },
  },
);
