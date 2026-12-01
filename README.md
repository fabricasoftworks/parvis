# Parvis CMS

**Open-source website & content management system built specifically for Catholic parishes.**

> _Parvis_ (n.) — the open courtyard or square before the main entrance of a church or cathedral.

Parvis gives parishes a fast, dignified, always-accurate online presence — making Mass times, Confession schedules, Holy Day overrides, weekly bulletins, and parish ministries effortless to keep current.

- **Self-hostable:** Deploy directly to your parish's own free Cloudflare account (Workers + D1 + R2) with a single `pnpm alchemy:deploy`.
- **Hosted non-profit option (coming soon at `parvis.church`):** Multi-tenant hosting powered by the exact same open-source apps + isolated per-parish Turso (libSQL) databases — 100% feature parity, zero paywalled features.
- **Docs & self-hosting guides:** `parviscms.org` (`apps/docs`).

## Architecture

```text
parvis/
├── alchemy.run.ts          # Single-stack Alchemy IaC (Cloudflare D1, R2, KV, Site, Admin)
├── packages/
│   ├── core/               # @parvis/core — Drizzle SQLite schema (D1 + Turso),
│   │                       #   liturgical calendar & schedule override resolver,
│   │                       #   TenantResolver seam, Better Auth (magic link + password)
│   └── ui/                 # @parvis/ui — Shared liturgical tokens + @ui-sdk/react components
└── apps/
    ├── site/               # @parvis/site — Astro 7 public parish website
    ├── admin/              # @parvis/admin — TanStack Start parish CMS admin
    └── docs/               # @parvis/docs — Astro Starlight docs (parviscms.org)
```

## Quick Start

```bash
pnpm install

# Format, type-aware Oxlint + Effect LSP strict rules, and tsrs type-check in one pass
pnpm check

# Run unit & SQLite migration integration tests
pnpm test

# Start individual apps locally (uses realistic St. Joseph Parish demo data out of the box)
pnpm dev:site    # http://localhost:4321
pnpm dev:admin   # http://localhost:3001
pnpm dev:docs    # http://localhost:4322

# Full-stack Cloudflare local dev & deployment via Alchemy
pnpm alchemy:dev
pnpm alchemy:deploy
```

## Database & Migrations

`@parvis/core` uses a single **Drizzle ORM SQLite** schema shared across:

- **Cloudflare D1** (self-hosted primary)
- **Turso / libSQL** (multi-tenant `parvis.church` hosted platform)
- **Local SQLite** (local dev & automated tests)

Generate SQLite migrations after schema edits:

```bash
pnpm db:generate
```

## License

MIT — see [LICENSE](./LICENSE).
