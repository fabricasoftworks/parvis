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
    extends: [effectStrict],
    ignorePatterns: [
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
      // Soundness & strict TypeScript discipline
      "typescript/no-explicit-any": "error",
      "typescript/no-non-null-assertion": "error",
      "typescript/no-unnecessary-type-assertion": "error",
      "typescript/prefer-ts-expect-error": "error",
      "typescript/prefer-nullish-coalescing": ["error", { ignorePrimitives: { boolean: true } }],
      "typescript/switch-exhaustiveness-check": [
        "error",
        { allowDefaultCaseForExhaustiveSwitch: false, requireDefaultForNonUnion: true },
      ],
      "typescript/no-floating-promises": "error",
      "typescript/no-misused-promises": "error",
      "typescript/no-unnecessary-condition": "error",
      "typescript/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      "typescript/no-unsafe-argument": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/restrict-template-expressions": "error",
      "typescript/require-await": "error",
      "typescript/return-await": ["error", "in-try-catch"],

      // Extra Effect-TS strictness on top of the strict preset
      "effecttsgo/any-unknown-in-error-context": "error",
      "effecttsgo/deterministic-keys": "error",

      // Clean code hygiene
      eqeqeq: ["error", "always"],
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
      ci: {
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
