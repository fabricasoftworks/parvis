# Security Policy

Parvis CMS manages parish administration accounts, authentication, and database records that may include parishioner personal data. If you find a security issue, please report it privately so we can address it responsibly.

## Reporting a Vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Use GitHub's Private Vulnerability Reporting to submit a report directly to maintainers:

- [Report a vulnerability on GitHub](https://github.com/fabricasoftworks/parvis/security/advisories/new)

Include:

- A clear description of the vulnerability and its security impact
- Minimal reproduction steps or proof-of-concept
- Affected app or package (`apps/admin`, `apps/site`, `apps/console`, `packages/core`, etc.)

We aim to acknowledge reports within **3 business days** and coordinate a fix before public disclosure.

## Supported Versions

Parvis CMS is currently in active pre-1.0 development. Security fixes are applied to the `main` branch and the latest tagged release.

## Out of Scope

To prevent automated or low-signal reports from slowing down real security triage, the following are explicitly **out of scope**:

| Category                                              | Rationale                                                                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Public parish content**                             | Mass times, announcements, parish pages, staff directories, and uploaded bulletin PDFs on `apps/site` and `/api/media/*` are intentionally public.                        |
| **Pre-`/setup` first-run state**                      | A brand-new deployment with zero users intentionally allows creating the initial admin account at `/setup` (protected by a single-use guard once the first admin exists). |
| **Local development defaults**                        | Running `pnpm dev:*` against local `.parvis-dev.db` over plain HTTP on `localhost` is for local development only, not a production hardening target.                      |
| **Self-hosted TLS / Cloudflare misconfiguration**     | Missing HTTPS, weak external secrets, or misconfigured third-party DNS/proxy rules in a self-hosted deployment are the operator's responsibility.                         |
| **Theoretical / scanner-only reports without impact** | Automated scanner output (missing generic headers, version banners, or unexploitable findings) without a realistic attack scenario will be closed.                        |
