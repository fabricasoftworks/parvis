import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";

/**
 * Parvis Self-Hosted Cloudflare Stack (Single Stack)
 *
 * Provisions everything a Catholic parish needs on Cloudflare's free/low-cost tier:
 * - Cloudflare D1 database (SQLite primary for self-hosted deployments)
 * - Cloudflare R2 bucket (zero-egress storage for weekly bulletin PDFs & media)
 * - Cloudflare KV namespace (edge cache & session state)
 * - Astro public parish site (@parvis/site)
 * - TanStack Start parish CMS admin (@parvis/admin)
 *
 * Hosted platform deployments (parvis.church) reuse these exact apps with a
 * multi-tenant Turso TenantResolver in place of the single D1 binding.
 */

export const Database = Cloudflare.D1.Database("ParvisDatabase", {
  migrations: "./packages/core/migrations",
});

export const MediaBucket = Cloudflare.R2.Bucket("ParvisMedia");

export const Cache = Cloudflare.KV.Namespace("ParvisCache");

export const Site = Cloudflare.Website.Astro("ParvisSite", {
  rootDir: "./apps/site",
  env: {
    DB: Database,
    MEDIA: MediaBucket,
    CACHE: Cache,
    PARVIS_DB_DRIVER: "d1",
  },
});

export const Admin = Cloudflare.Website.Vite("ParvisAdmin", {
  rootDir: "./apps/admin",
  env: {
    DB: Database,
    MEDIA: MediaBucket,
    CACHE: Cache,
    PARVIS_DB_DRIVER: "d1",
    BETTER_AUTH_SECRET: Config.Redacted("BETTER_AUTH_SECRET"),
    RESEND_API_KEY: Config.Redacted("RESEND_API_KEY"),
  },
});

export type SiteEnv = Cloudflare.InferEnv<typeof Site>;
export type AdminEnv = Cloudflare.InferEnv<typeof Admin>;

export default Alchemy.Stack(
  "Parvis",
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const db = yield* Database;
    const media = yield* MediaBucket;
    const site = yield* Site;
    const admin = yield* Admin;

    return {
      databaseId: db.databaseId,
      mediaBucket: media.bucketName,
      siteUrl: site.url,
      adminUrl: admin.url,
    };
  }),
);
