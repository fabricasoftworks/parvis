import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";
import { Admin } from "./infra/admin.ts";
import { Database } from "./infra/database.ts";
import { Site } from "./infra/site.ts";
import { MediaBucket } from "./infra/storage.ts";

export type { AdminEnv } from "./infra/admin.ts";
export type { SiteEnv } from "./infra/site.ts";

/**
 * Parvis Self-Hosted Cloudflare Stack (Single Stack)
 * Composes modular infrastructure resources defined under `infra/`.
 */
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
