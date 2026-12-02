import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { strict as effectStrict } from "@effect/tsgo/oxlint-presets";
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    semi: true,
    singleQuote: false,
    trailingComma: "all",
    printWidth: 100,
    ignorePatterns: [
      "**/dist/**",
      "**/.astro/**",
      "**/.alchemy/**",
      "**/.tanstack/**",
      "**/migrations/**",
      "**/routeTree.gen.ts",
      "pnpm-lock.yaml",
    ],
  },
  lint: {
    extends: [cloudflare, effectStrict],
    env: cloudflare.env,
    ignorePatterns: [
      ...cloudflare.ignorePatterns,
      "**/dist/**",
      "**/.astro/**",
      "**/.alchemy/**",
      "**/.tanstack/**",
      "**/migrations/**",
      "**/routeTree.gen.ts",
      "**/*.astro",
      "**/*.mdx",
    ],
    plugins: [
      "typescript",
      "unicorn",
      "oxc",
      "import",
      "react",
      "react-perf",
      "jsx-a11y",
      "vitest",
      "promise",
    ],
    categories: {
      correctness: "error",
      suspicious: "error",
      perf: "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    rules: {
      // Effect-TS (`import * as Effect from "effect/Effect"`) and vertical domain modules
      // (`import * as Schedule from "@parvis/core/schedule"`) intentionally use namespace imports.
      "import/no-namespace": "off",

      // Extra TypeScript & Effect-TS strictness layered on top of @cloudflare/oxlint-config + effectStrict
      "typescript/prefer-ts-expect-error": "error",
      "typescript/prefer-nullish-coalescing": ["error", { ignorePrimitives: { boolean: true } }],
      "typescript/switch-exhaustiveness-check": [
        "error",
        { allowDefaultCaseForExhaustiveSwitch: false, requireDefaultForNonUnion: true },
      ],
      "typescript/no-unnecessary-condition": "error",
      "typescript/restrict-template-expressions": "error",
      "typescript/require-await": "error",
      "typescript/return-await": ["error", "in-try-catch"],

      // Extra Effect-TS strictness on top of the strict preset
      "effecttsgo/any-unknown-in-error-context": "error",
      "effecttsgo/deterministic-keys": "error",

      // Clean code hygiene
      "no-console": ["error", { allow: ["info", "warn", "error"] }],
      "no-var": "error",
      "prefer-const": "error",
    },
    overrides: [
      {
        files: ["**/*.test.ts", "**/*.test.tsx"],
        rules: {
          "no-console": "off",
        },
      },
      {
        // HTML5 <meta charSet="utf-8"> requires the hyphenated IANA charset name
        files: ["apps/*/src/routes/__root.tsx"],
        rules: {
          "unicorn/text-encoding-identifier-case": "off",
        },
      },
      {
        // React 19 automatic JSX runtime + idiomatic slot props & event handlers
        files: ["apps/admin/**/*.tsx", "apps/console/**/*.tsx", "packages/ui/**/*.tsx"],
        rules: {
          "react/react-in-jsx-scope": "off",
          "react-perf/jsx-no-new-function-as-prop": "off",
          "react-perf/jsx-no-new-object-as-prop": "off",
          "react-perf/jsx-no-new-array-as-prop": "off",
          "react-perf/jsx-no-jsx-as-prop": "off",
          "jsx-a11y/control-has-associated-label": [
            "error",
            {
              ignoreElements: [
                "audio",
                "canvas",
                "embed",
                "input",
                "textarea",
                "tr",
                "td",
                "th",
                "video",
              ],
            },
          ],
        },
      },
    ],
  },
  // `vp run ci`: unified static check + infra typecheck + test pipeline (also run by .vite-hooks/pre-push)
  run: {
    tasks: {
      "astro:sync": {
        command: [
          "node apps/site/node_modules/astro/bin/astro.mjs sync --root apps/site",
          "node apps/docs/node_modules/astro/bin/astro.mjs sync --root apps/docs",
        ],
      },
      ci: {
        dependsOn: ["astro:sync"],
        command: [
          "effect-tsgo vp check --deny-warnings",
          "effect-tsgo tsc --noEmit",
          "vp test run --root packages/core",
          "vp test run --root packages/platform",
        ],
      },
    },
  },
});
