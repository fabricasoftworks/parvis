import * as Cloudflare from "@alchemy.run/cloudflare";
import { Database } from "./database.ts";
import { Cache, MediaBucket } from "./storage.ts";

/**
 * Public Astro parish website deployed to Cloudflare Workers.
 */
export const Site = Cloudflare.Website.Astro("ParvisSite", {
  rootDir: "./apps/site",
  env: {
    DB: Database,
    MEDIA: MediaBucket,
    CACHE: Cache,
    PARVIS_DB_DRIVER: "d1",
  },
});

export type SiteEnv = Cloudflare.InferEnv<typeof Site>;
