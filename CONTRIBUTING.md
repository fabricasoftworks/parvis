# Contributing to Parvis CMS

Thank you for helping build open-source web software for Catholic parishes and pastorates. Please take a few minutes to read this guide—it saves both you and maintainers time.

## The One Rule

**You must understand your code.** Using AI tools to explore the codebase or draft code is fine, provided you read [`AI_POLICY.md`](./AI_POLICY.md), disclose the tools you used, and can explain and defend every line of your diff without AI assistance.

## Start With a Discussion or Issue for Larger Changes

Before writing code for a larger change, open a [GitHub Discussion](https://github.com/fabricasoftworks/parvis/discussions) or [Feature Proposal](https://github.com/fabricasoftworks/parvis/issues/new/choose) so we can align on scope, parish workflows, and terminology ([`TERMINOLOGY.md`](./TERMINOLOGY.md)).

Larger changes include:

- New features or changes to existing parish/admin workflows
- Schema, Effect service contract, or Alchemy/Cloudflare infrastructure changes
- Broad refactors across multiple packages or apps
- Any change to [`design/`](./design/README.md) or [`TERMINOLOGY.md`](./TERMINOLOGY.md)

Small, focused bug fixes, test additions, and documentation typos do not require an issue first.

## Local Development

Requirements: **Node.js 22+** and **pnpm 12** (pinned in `package.json`).

```bash
pnpm install

# Run any app locally (Site & Admin share the repo-root .parvis-dev.db)
pnpm dev:site     # Public Parish Site  -> http://localhost:4321
pnpm dev:admin    # Parish Admin CMS    -> http://localhost:3001
pnpm dev:console  # Hosting Console     -> http://localhost:3002
pnpm dev:docs     # Documentation       -> http://localhost:4322
```

When running the Admin CMS for the first time, visit `/setup` to create the initial parish admin account.

## Before Opening a Pull Request

Run the full verification suite locally (also enforced by the `.vite-hooks/pre-push` hook and GitHub Actions CI):

```bash
pnpm fmt
pnpm check   # vp run ci: format check, 485 oxlint rules + @effect/tsgo strict, tsc, Vitest
pnpm build   # builds all 7 packages and apps
```

Guidelines:

- **Use Conventional Commit titles** for PRs (for example, `feat(site): add holy day banner`, `fix(admin): preserve mass language on edit`, `docs: clarify D1 setup`).
- **Keep PRs focused.** One problem per pull request; avoid unrelated formatting or refactors.
- **Follow [`AGENTS.md`](./AGENTS.md)** and [`TERMINOLOGY.md`](./TERMINOLOGY.md).
- **Include screenshots or recordings** for any UI change to the Parish Site, Admin CMS, or Console.

## Questions?

Ask setup questions, share parish needs, or propose early ideas in [GitHub Discussions](https://github.com/fabricasoftworks/parvis/discussions).
