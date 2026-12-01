import {
  createLocalDb,
  createParvisAuth,
  createTursoDb,
  formatIsoDate,
  getDemoParishSnapshot,
  getLiturgicalDayInfo,
  ParishRepository,
  ParvisDb,
  TenantResolver,
  type ParvisDatabase,
} from "@parvis/core";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { getCloudflareEnv } from "../env.ts";

/**
 * Resolve the active parish database for server functions & API routes:
 * 1. Cloudflare D1 binding (self-hosted primary via Alchemy)
 * 2. Turso / libSQL env credentials (hosted platform or remote libSQL)
 * 3. Local SQLite file fallback for standalone dev
 */
export async function resolveAdminDb(request: Request): Promise<ParvisDatabase> {
  const cfEnv = await getCloudflareEnv();

  if (cfEnv.DB !== undefined) {
    const tenant = await Effect.runPromise(
      Effect.gen(function* () {
        const resolver = yield* TenantResolver;
        return yield* resolver.resolve(request);
      }).pipe(Effect.provide(TenantResolver.layerSingleParishD1({ d1: cfEnv.DB }))),
    );
    return tenant.db;
  }

  const tursoUrl = process.env["TURSO_DATABASE_URL"];
  if (tursoUrl !== undefined && tursoUrl !== "") {
    return createTursoDb({
      url: tursoUrl,
      authToken: process.env["TURSO_AUTH_TOKEN"],
    });
  }

  const { db } = createLocalDb(process.env["PARVIS_LOCAL_DB_URL"] ?? "file:./.parvis-dev.db");
  return db;
}

export async function createAdminAuthForRequest(request: Request) {
  const cfEnv = await getCloudflareEnv();
  const db = await resolveAdminDb(request);
  const url = new URL(request.url);

  const secret =
    (typeof cfEnv.BETTER_AUTH_SECRET === "string" ? cfEnv.BETTER_AUTH_SECRET : undefined) ??
    process.env["BETTER_AUTH_SECRET"] ??
    "parvis-dev-only-secret-change-in-production-32chars";

  return createParvisAuth({
    db,
    baseURL: process.env["BETTER_AUTH_URL"] ?? url.origin,
    secret,
  });
}

export async function loadAdminParishOverview() {
  const todayIso = formatIsoDate(new Date());
  const liturgy = getLiturgicalDayInfo(todayIso);

  try {
    const cfEnv = await getCloudflareEnv();
    if (cfEnv.DB !== undefined) {
      const dbLayer = ParvisDb.layerD1(cfEnv.DB);
      const repoLayer = ParishRepository.layer.pipe(Layer.provide(dbLayer));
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
      return { snapshot, todayIso, liturgy, source: "d1" as const };
    }
  } catch {
    // Fall back to seeded demo data in standalone dev
  }

  return {
    snapshot: getDemoParishSnapshot(),
    todayIso,
    liturgy,
    source: "demo" as const,
  };
}
