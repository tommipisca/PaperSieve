import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

// GitHub Pages cannot send response headers, so the policy travels in the page.
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "connect-src https://api.openalex.org",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

/** Build only: the dev server injects inline styles, which this policy blocks. */
function contentSecurityPolicy(): Plugin {
  return {
    name: "papersieve:content-security-policy",
    apply: "build",
    transformIndexHtml: {
      // Runs last, so the policy ends up above every tag Vite adds.
      order: "post",
      handler: (html) =>
        html.replace(
          /<meta charset="utf-8"\s*\/?>/i,
          (charset) =>
            `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`,
        ),
    },
  };
}

export default defineConfig({
  base: "/PaperSieve/",
  plugins: [contentSecurityPolicy()],
  build: {
    // Inlined fonts would become data: URLs, which the policy blocks.
    assetsInlineLimit: 0,
    rolldownOptions: { input: ["index.html", "kept.html"] },
  },
  preview: { port: 4173, strictPort: true },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
});
