import { PlatformDb } from "@parvis/platform/drizzle";
import { getDemoPlatformOverview } from "@parvis/platform/seed";
import * as PlatformTenant from "@parvis/platform/tenant";
import * as Effect from "effect/Effect";
import { getConsoleCloudflareEnv } from "../env.ts";

export async function loadConsoleOverview() {
  try {
    const cfEnv = await getConsoleCloudflareEnv();
    if (cfEnv.CONSOLE_DB !== undefined) {
      const overview = await Effect.runPromise(
        PlatformTenant.getOverview.pipe(Effect.provide(PlatformDb.layerD1(cfEnv.CONSOLE_DB))),
      );
      if (overview.tenants.length > 0) {
        return { overview, source: "d1" as const };
      }
    }
  } catch {
    // Fall back to demo fleet in standalone local dev
  }

  return {
    overview: getDemoPlatformOverview(),
    source: "demo" as const,
  };
}
