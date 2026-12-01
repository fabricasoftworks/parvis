import { Actor } from "@parvis/core/actor";
import { createParvisAuth } from "@parvis/core/auth";
import { createLocalDb, createTursoDb, ParvisDb } from "@parvis/core/drizzle";
import type { ParvisDatabase } from "@parvis/core/drizzle";
import { StorageError } from "@parvis/core/errors";
import * as Media from "@parvis/core/media";
import * as Parish from "@parvis/core/parish";
import { formatIsoDate, getLiturgicalDayInfo } from "@parvis/core/schedule";
import { getDemoParishSnapshot, seedDemoParish } from "@parvis/core/seed";
import { TenantResolver } from "@parvis/core/tenant";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { getCloudflareEnv } from "../env.ts";

let localDbBootstrapped = false;

/**
 * Local filesystem MediaStorage layer used only in standalone Node local dev
 * when Cloudflare R2 (`env.MEDIA`) is not bound.
 */
function createLocalFsMediaLayer(rootDir: string): Layer.Layer<Media.MediaStorage> {
  return Layer.succeed(Media.MediaStorage, {
    put: Effect.fn("MediaStorage.localFs.put")(function* (input: Media.PutObjectInput) {
      yield* Effect.tryPromise({
        try: async () => {
          const fs = await import("node:fs/promises");
          const path = await import("node:path");
          const filePath = path.join(rootDir, input.key);
          await fs.mkdir(path.dirname(filePath), { recursive: true });
          await fs.writeFile(filePath, input.body);
          await fs.writeFile(
            `${filePath}.meta.json`,
            JSON.stringify({ contentType: input.contentType }),
          );
        },
        catch: (cause) => new StorageError({ operation: "localFs.put", key: input.key, cause }),
      });
    }),
    get: Effect.fn("MediaStorage.localFs.get")(function* (key: string) {
      return yield* Effect.tryPromise({
        try: async (): Promise<Option.Option<Media.StoredObject>> => {
          const fs = await import("node:fs/promises");
          const path = await import("node:path");
          const filePath = path.join(rootDir, key);
          try {
            const bytes = await fs.readFile(filePath);
            let contentType = "application/octet-stream";
            try {
              const metaRaw = await fs.readFile(`${filePath}.meta.json`, "utf8");
              const parsed: unknown = JSON.parse(metaRaw);
              if (
                typeof parsed === "object" &&
                parsed !== null &&
                "contentType" in parsed &&
                typeof parsed.contentType === "string"
              ) {
                contentType = parsed.contentType;
              }
            } catch {
              // fallback to octet-stream
            }
            return Option.some({
              body: new Uint8Array(bytes),
              contentType,
              sizeBytes: bytes.byteLength,
            });
          } catch {
            return Option.none();
          }
        },
        catch: (cause) => new StorageError({ operation: "localFs.get", key, cause }),
      });
    }),
    delete: Effect.fn("MediaStorage.localFs.delete")(function* (key: string) {
      yield* Effect.tryPromise({
        try: async () => {
          const fs = await import("node:fs/promises");
          const path = await import("node:path");
          const filePath = path.join(rootDir, key);
          await fs.rm(filePath, { force: true });
          await fs.rm(`${filePath}.meta.json`, { force: true });
        },
        catch: (cause) => new StorageError({ operation: "localFs.delete", key, cause }),
      });
    }),
  });
}

async function ensureLocalSqliteBootstrapped(dbUrl: string): Promise<void> {
  if (localDbBootstrapped) {
    return;
  }
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { client, close } = createLocalDb(dbUrl);
  try {
    const candidateDirs = [
      path.resolve(process.cwd(), "../../packages/core/migrations"),
      path.resolve(process.cwd(), "packages/core/migrations"),
    ];
    const migrationsDir = candidateDirs.find((dir) => fs.existsSync(dir));
    if (migrationsDir !== undefined) {
      const sqlFiles = fs
        .readdirSync(migrationsDir)
        .filter((f) => f.endsWith(".sql"))
        .toSorted();
      const allStatements: Array<string> = [];
      for (const file of sqlFiles) {
        const sqlText = fs.readFileSync(path.join(migrationsDir, file), "utf8");
        const statements = sqlText
          .split("--> statement-breakpoint")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((stmt) =>
            stmt
              .replace(/^CREATE TABLE `/i, "CREATE TABLE IF NOT EXISTS `")
              .replace(/^CREATE UNIQUE INDEX `/i, "CREATE UNIQUE INDEX IF NOT EXISTS `")
              .replace(/^CREATE INDEX `/i, "CREATE INDEX IF NOT EXISTS `"),
          );
        allStatements.push(...statements);
      }
      if (allStatements.length > 0) {
        await client.batch(allStatements, "write");
      }
    }
    await Effect.runPromise(seedDemoParish.pipe(Effect.provide(ParvisDb.layerLocal(dbUrl))));
    localDbBootstrapped = true;
  } finally {
    close();
  }
}

export type AdminRuntimeServices = ParvisDb | Media.MediaStorage | Actor;

/**
 * Execute an Effect program against the active parish runtime:
 * - On Cloudflare Workers / Alchemy: uses native `DB` (D1) + `MEDIA` (R2) bindings.
 * - With `TURSO_DATABASE_URL`: connects to Turso over HTTP.
 * - In standalone local dev: auto-bootstraps `.parvis-dev.db` + `.parvis-dev-media/`.
 */
export async function runAdminEffect<A, E>(
  effect: Effect.Effect<A, E, AdminRuntimeServices>,
): Promise<{ readonly data: A; readonly source: "d1" | "turso" | "local" }> {
  const cfEnv = await getCloudflareEnv();
  const actorLayer = Actor.layer({
    type: "parish_admin",
    userId: "usr_01JDEVADMIN000000000000000",
  });

  if (cfEnv.DB !== undefined) {
    const storageLayer =
      cfEnv.MEDIA !== undefined
        ? Media.MediaStorage.layerR2(cfEnv.MEDIA)
        : Media.MediaStorage.layerMemory();
    const runtimeLayer = Layer.mergeAll(ParvisDb.layerD1(cfEnv.DB), storageLayer, actorLayer);
    const data = await Effect.runPromise(effect.pipe(Effect.provide(runtimeLayer)));
    return { data, source: "d1" };
  }

  const tursoUrl = process.env["TURSO_DATABASE_URL"];
  if (tursoUrl !== undefined && tursoUrl !== "") {
    const storageLayer =
      cfEnv.MEDIA !== undefined
        ? Media.MediaStorage.layerR2(cfEnv.MEDIA)
        : createLocalFsMediaLayer(".parvis-dev-media");
    const runtimeLayer = Layer.mergeAll(
      ParvisDb.layerTurso({ url: tursoUrl, authToken: process.env["TURSO_AUTH_TOKEN"] }),
      storageLayer,
      actorLayer,
    );
    const data = await Effect.runPromise(effect.pipe(Effect.provide(runtimeLayer)));
    return { data, source: "turso" };
  }

  const localDbUrl = process.env["PARVIS_LOCAL_DB_URL"] ?? "file:./.parvis-dev.db";
  await ensureLocalSqliteBootstrapped(localDbUrl);
  const runtimeLayer = Layer.mergeAll(
    ParvisDb.layerLocal(localDbUrl),
    createLocalFsMediaLayer(".parvis-dev-media"),
    actorLayer,
  );
  const data = await Effect.runPromise(effect.pipe(Effect.provide(runtimeLayer)));
  return { data, source: "local" };
}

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

  const localDbUrl = process.env["PARVIS_LOCAL_DB_URL"] ?? "file:./.parvis-dev.db";
  await ensureLocalSqliteBootstrapped(localDbUrl);
  const { db } = createLocalDb(localDbUrl);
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

  const { data: snapshot, source } = await runAdminEffect(
    Parish.getSnapshot.pipe(
      Effect.catchTag("@parvis/core/ParishNotFoundError", () =>
        Effect.succeed(getDemoParishSnapshot()),
      ),
    ),
  );

  return { snapshot, todayIso, liturgy, source };
}
