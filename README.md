# Parvis CMS

**Open-source website & content management system built specifically for Catholic parishes.**

> _Parvis_ (n.) — the open courtyard or square before the main entrance of a church or cathedral.

Parvis gives parishes a fast, dignified, always-accurate online presence — making Mass times, Confession schedules, Holy Day overrides, weekly bulletins, and parish ministries effortless to keep current.

- **Self-hostable:** Deploy a single parish or multi-church pastorate to your own free Cloudflare account (Workers + D1 + R2) with `pnpm alchemy:deploy` — or self-host the full multi-parish **Parvis Console** for an entire diocese.
- **Hosted non-profit option (coming soon at `parvis.church`):** Powered by the exact same open-source `site`, `admin`, and `console` apps + isolated per-parish Turso (libSQL) databases — 100% open source, zero paywalled features.
- **Docs & self-hosting guides:** `parviscms.org` (`apps/docs`).

## Architecture

```text
parvis/
├── alchemy.run.ts          # Single-stack Alchemy composition entrypoint
├── infra/                  # Modular Cloudflare resources (database, storage, site, admin, console)
├── vite.config.ts          # Vite+ (vp) fmt, type-aware Oxlint + @effect/tsgo strict rules, vp run ci
├── .vite-hooks/pre-push    # Runs `vp run ci` before every push
├── packages/
│   ├── core/               # @parvis/core — Vertical Effect v4 parish domain modules
│   │   └── src/
│   │       ├── actor.ts    # Effect Actor service (Public, ParishAdmin, ParishEditor, GroupLeader, System)
│   │       ├── drizzle/    # Prefixed Crockford base32 IDs, soft-delete timestamps, ParvisDb (D1 + Turso)
│   │       ├── parish/     # Parish profile, multi-church pastorate campuses, clergy/staff, snapshot
│   │       ├── schedule/   # Mass/Confession/Adoration rules, Holy Day overrides, liturgical calendar
│   │       ├── bulletin/   # First-class weekly bulletins + R2 tombstone enqueue
│   │       ├── media/      # MediaStorage Effect service (R2 / memory) + tombstone sweeper
│   │       ├── group/      # Ministries & sub-site-ready parish groups
│   │       ├── content/    # Announcements & pages (parish-wide or group-scoped)
│   │       ├── auth/       # Better Auth (magic link + optional password)
│   │       └── tenant/     # TenantResolver seam (single-parish D1 + multi-tenant Turso)
│   ├── platform/           # @parvis/platform — Open-source multi-parish / diocesan console domain
│   │   └── src/
│   │       ├── tenant/     # Tenant registry, custom domains + shared-domain path routing, migration logs
│   │       └── provisioner/# TursoProvisioner, CloudflareDomains, TenantRoutingCache (KV), provisionTenant
│   └── ui/                 # @parvis/ui — Shared liturgical tokens + @ui-sdk/react components
└── apps/
    ├── site/               # @parvis/site — Astro 7 public parish & pastorate website
    ├── admin/              # @parvis/admin — TanStack Start parish CMS admin
    ├── console/            # @parvis/console — TanStack Start multi-parish & diocesan host console
    └── docs/               # @parvis/docs — Astro Starlight docs (parviscms.org)
```

## Quick Start

```bash
pnpm install

# Unified CI pass: Oxfmt + type-aware Oxlint + @effect/tsgo strict rules + tsrs + infra tsc + tests
pnpm check

# Start individual apps locally (uses realistic demo data out of the box)
pnpm dev:site     # http://localhost:4321
pnpm dev:admin    # http://localhost:3001
pnpm dev:console  # http://localhost:3002
pnpm dev:docs     # http://localhost:4322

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
