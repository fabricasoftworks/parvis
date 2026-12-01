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
  readonly source: "d1" | "turso" | "local" | "demo";
}

function isD1Database(value: unknown): value is D1Database {
  return (
    typeof value === "object" &&
    value !== null &&
    "prepare" in value &&
    typeof value.prepare === "function"
  );
}

const loadSnapshotWithFallback = Parish.getSnapshot.pipe(
  Effect.catchTag("@parvis/core/ParishNotFoundError", () =>
    Effect.succeed(getDemoParishSnapshot()),
  ),
);

/**
 * Resolve parish data for the incoming request via Effect services.
 *
 * 1. Under Alchemy / Cloudflare Workers (`DB` binding present): `ParvisDb.layerD1`
 * 2. When `TURSO_DATABASE_URL` is configured: `ParvisDb.layerTurso`
 * 3. In local dev when the shared `.parvis-dev.db` created by `@parvis/admin` exists: `ParvisDb.layerLocal`
 * 4. Otherwise (fresh static build / preview): deterministic demo parish snapshot.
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
        loadSnapshotWithFallback.pipe(Effect.provide(ParvisDb.layerD1(mod.env.DB))),
      );
      return { snapshot, todayIso, liturgy, source: "d1" };
    }
  } catch {
    // Running outside Cloudflare Workers runtime — check Turso or shared local SQLite
  }

  const tursoUrl = process.env["TURSO_DATABASE_URL"];
  if (tursoUrl !== undefined && tursoUrl !== "") {
    const snapshot = await Effect.runPromise(
      loadSnapshotWithFallback.pipe(
        Effect.provide(
          ParvisDb.layerTurso({
            url: tursoUrl,
            authToken: process.env["TURSO_AUTH_TOKEN"],
          }),
        ),
      ),
    );
    return { snapshot, todayIso, liturgy, source: "turso" };
  }

  try {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const repoRoot = path.resolve(import.meta.dirname, "../../../..");
    const defaultDbPath = path.join(repoRoot, ".parvis-dev.db");
    const explicitUrl = process.env["PARVIS_LOCAL_DB_URL"];
    const hasLocalFile = explicitUrl !== undefined || fs.existsSync(defaultDbPath);
    if (hasLocalFile) {
      const dbUrl = explicitUrl ?? `file:${defaultDbPath}`;
      const snapshot = await Effect.runPromise(
        loadSnapshotWithFallback.pipe(Effect.provide(ParvisDb.layerLocal(dbUrl))),
      );
      return { snapshot, todayIso, liturgy, source: "local" };
    }
  } catch {
    // Edge runtime or local SQLite unavailable — fall back cleanly to demo data
  }

  return {
    snapshot: getDemoParishSnapshot(),
    todayIso,
    liturgy,
    source: "demo",
  };
}
