import { ParvisDb } from "@parvis/core/drizzle";
import * as Parish from "@parvis/core/parish";
import { formatIsoDate, getLiturgicalDayInfo } from "@parvis/core/schedule";
import type { LiturgicalDayInfo } from "@parvis/core/schedule";
import { getDemoParishSnapshot } from "@parvis/core/seed";
import * as Effect from "effect/Effect";

export interface LoadedParishContext {
  readonly snapshot: Parish.ParishSnapshot;
  readonly todayIso: string;
  readonly liturgy: LiturgicalDayInfo;
  readonly source: "d1" | "demo";
}

function isD1Database(value: unknown): value is D1Database {
  return (
    typeof value === "object" &&
    value !== null &&
    "prepare" in value &&
    typeof value.prepare === "function"
  );
}

/**
 * Resolve parish data for the incoming request via Effect services.
 *
 * - Under Alchemy / Cloudflare Workers (`DB` binding present): provides `ParvisDb.layerD1`
 *   once at the request entry point and loads `Parish.getSnapshot`.
 * - During standalone `astro dev` / static preview: falls back cleanly to the demo parish.
 * - Hosted `parvis.church` deployments swap in `TenantResolver.layerMultiTenantTurso`.
 */
export async function loadParishContext(_request: Request): Promise<LoadedParishContext> {
  const todayIso = formatIsoDate(new Date());
  const liturgy = getLiturgicalDayInfo(todayIso);

  try {
    const cfSpecifier = "cloudflare:workers";
    const mod: unknown = await import(/* @vite-ignore */ cfSpecifier);
    if (
      typeof mod === "object" &&
      mod !== null &&
      "env" in mod &&
      typeof mod.env === "object" &&
      mod.env !== null &&
      "DB" in mod.env &&
      isD1Database(mod.env.DB)
    ) {
      const snapshot = await Effect.runPromise(
        Parish.getSnapshot.pipe(
          Effect.catchTag("@parvis/core/ParishNotFoundError", () =>
            Effect.succeed(getDemoParishSnapshot()),
          ),
          Effect.provide(ParvisDb.layerD1(mod.env.DB)),
        ),
      );
      return { snapshot, todayIso, liturgy, source: "d1" };
    }
  } catch {
    // Running outside Cloudflare Workers runtime — fall back to demo data
  }

  return {
    snapshot: getDemoParishSnapshot(),
    todayIso,
    liturgy,
    source: "demo",
  };
}
