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
├── alchemy.run.ts          # Single-stack Alchemy composition entrypoint
├── infra/                  # Modular Cloudflare resources (database, storage, site, admin)
├── vite.config.ts          # Vite+ (vp) fmt, type-aware Oxlint + @effect/tsgo strict rules, vp run ci
├── .vite-hooks/pre-push    # Runs `vp run ci` before every push
├── packages/
│   ├── core/               # @parvis/core — Vertical Effect v4 domain modules
│   │   └── src/
│   │       ├── actor.ts    # Effect Actor service (Public, ParishAdmin, ParishEditor, GroupLeader, System)
│   │       ├── drizzle/    # Prefixed Crockford base32 IDs, soft-delete timestamps, ParvisDb (D1 + Turso)
│   │       ├── parish/     # Parish profile, clergy/staff, snapshot composition
│   │       ├── schedule/   # Mass/Confession/Adoration rules, Holy Day overrides, liturgical calendar
│   │       ├── bulletin/   # First-class weekly bulletins + R2 tombstone enqueue
│   │       ├── media/      # MediaStorage Effect service (R2 / memory) + tombstone sweeper
│   │       ├── group/      # Ministries & sub-site-ready parish groups
│   │       ├── content/    # Announcements & pages (parish-wide or group-scoped)
│   │       ├── auth/       # Better Auth (magic link + optional password)
│   │       └── tenant/     # TenantResolver seam (single-parish D1 + multi-tenant Turso)
│   └── ui/                 # @parvis/ui — Shared liturgical tokens + @ui-sdk/react components
└── apps/
    ├── site/               # @parvis/site — Astro 7 public parish website
    ├── admin/              # @parvis/admin — TanStack Start parish CMS admin
    └── docs/               # @parvis/docs — Astro Starlight docs (parviscms.org)
```

## Quick Start

```bash
pnpm install

# Unified CI pass: Oxfmt + type-aware Oxlint + @effect/tsgo strict rules + tsrs + infra tsc + tests
pnpm check

# Start individual apps locally (uses realistic St. Joseph Parish demo data out of the box)
pnpm dev:site    # http://localhost:4321
pnpm dev:admin   # http://localhost:3001
pnpm dev:docs    # http://localhost:4322

# Full-stack Cloudflare local dev & deployment via Alchemy
pnpm alchemy:dev
pnpm alchemy:deploy
```

## Database & Migrations

`@parvis/core` uses co-located `*.sql.ts` Drizzle SQLite tables with soft deletes (`deleted_at`), SQLite `CHECK` constraints, and prefixed Crockford base32 IDs shared across:

- **Cloudflare D1** (self-hosted primary)
- **Turso / libSQL** (multi-tenant `parvis.church` hosted platform)
- **Local SQLite** (local dev & automated tests)

Generate SQLite migrations after schema edits:

```bash
pnpm db:generate
```

## License

MIT — see [LICENSE](./LICENSE).
