import * as Cloudflare from "@alchemy.run/cloudflare";

/**
 * Dedicated SQLite D1 database for the open-source Parvis Console
 * (stores tenant registry, custom domain mappings, and fleet migration logs).
 */
export const ConsoleDatabase = Cloudflare.D1.Database("ParvisConsoleDatabase", {
  migrations: "./packages/platform/migrations",
});

/**
 * Edge KV namespace storing fast `Host -> Turso DB` lookups consumed by
 * `@parvis/core/tenant`'s `TenantResolver.layerMultiTenantTurso`.
 */
export const TenantRoutes = Cloudflare.KV.Namespace("ParvisTenantRoutes");

/**
 * Open-source Parvis Console (TanStack Start) for multi-parish hosting
 * (powers parvis.church AND self-hosted Diocesan deployments).
 */
export const Console = Cloudflare.Website.Vite("ParvisConsole", {
  rootDir: "./apps/console",
  env: {
    CONSOLE_DB: ConsoleDatabase,
    TENANT_ROUTES: TenantRoutes,
  },
});

export type ConsoleEnv = Cloudflare.InferEnv<typeof Console>;
