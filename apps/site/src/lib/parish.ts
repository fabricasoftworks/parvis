import {
  formatIsoDate,
  getDemoParishSnapshot,
  getLiturgicalDayInfo,
  ParishRepository,
  ParvisDb,
  type LiturgicalDayInfo,
  type ParishSnapshot,
} from "@parvis/core";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

export interface LoadedParishContext {
  readonly snapshot: ParishSnapshot;
  readonly todayIso: string;
  readonly liturgy: LiturgicalDayInfo;
  readonly source: "d1" | "demo";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isD1Database(value: unknown): value is D1Database {
  return isRecord(value) && typeof value["prepare"] === "function";
}

/**
 * Resolve parish data for the incoming request via Effect services.
 *
 * - Under Alchemy / Cloudflare Workers (`DB` binding present): composes ParvisDb + ParishRepository
 *   and provides the full Layer once at the Astro request entry point.
 * - During standalone `astro dev` / static preview: falls back cleanly to the St. Joseph demo parish.
 * - Hosted `parvis.church` deployments swap in `TenantResolver.layerMultiTenantTurso`.
 */
export async function loadParishContext(_request: Request): Promise<LoadedParishContext> {
  const todayIso = formatIsoDate(new Date());
  const liturgy = getLiturgicalDayInfo(todayIso);

  try {
    const cfSpecifier = "cloudflare:workers";
    const mod: unknown = await import(/* @vite-ignore */ cfSpecifier);
    if (isRecord(mod) && isRecord(mod["env"]) && isD1Database(mod["env"]["DB"])) {
      const repoLayer = ParishRepository.layer.pipe(
        Layer.provide(ParvisDb.layerD1(mod["env"]["DB"])),
      );
      const snapshot = await Effect.runPromise(
        Effect.gen(function* () {
          const repo = yield* ParishRepository;
          return yield* repo.getSnapshot;
        }).pipe(
          Effect.catchTag("@parvis/core/ParishNotFoundError", () =>
            Effect.succeed(getDemoParishSnapshot()),
          ),
          Effect.provide(repoLayer),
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
