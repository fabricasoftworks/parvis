import * as Cloudflare from "@alchemy.run/cloudflare";

/**
 * Primary SQLite database for self-hosted Parvis deployments on Cloudflare D1.
 * Drizzle SQLite migrations from `@parvis/core` are applied automatically on deploy.
 */
export const Database = Cloudflare.D1.Database("ParvisDatabase", {
  migrations: "./packages/core/migrations",
});
