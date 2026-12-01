/// <reference types="astro/client" />

import type { SiteEnv } from "../../../alchemy.run.ts";

declare module "cloudflare:workers" {
  namespace Cloudflare {
    interface Env extends SiteEnv {}
  }
}
