import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Config from "effect/Config";
import { Database } from "./database.ts";
import { Cache, MediaBucket } from "./storage.ts";

/**
 * Parish CMS Admin (TanStack Start) deployed to Cloudflare Workers via Alchemy Vite.
 */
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

export type AdminEnv = Cloudflare.InferEnv<typeof Admin>;
