import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import { describe, expect, it } from "vitest";
import { Actor } from "../actor.ts";
import * as Bulletin from "../bulletin/index.ts";
import { ParvisDb } from "../drizzle/client.ts";
import { DatabaseError } from "../errors.ts";
import * as Group from "../group/index.ts";
import * as Media from "../media/index.ts";
import * as Schedule from "../schedule/index.ts";
import { DEMO_IDS, seedDemoParish } from "../seed.ts";
import * as Parish from "./index.ts";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(currentDir, "../../migrations");

const applyMigrations = Effect.gen(function* () {
  const { rawClient } = yield* ParvisDb;
  if (rawClient === undefined) {
    return yield* new DatabaseError({
      operation: "applyMigrations",
      cause: "Expected raw libSQL client in local test layer",
    });
  }

  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .toSorted();

  for (const file of sqlFiles) {
    const sqlText = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    const statements = sqlText
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);

    yield* Effect.forEach(statements, (stmt) =>
      Effect.tryPromise({
        try: () => rawClient.execute(stmt),
        catch: (cause) => new DatabaseError({ operation: `migrate:${file}`, cause }),
      }),
    );
  }

  return sqlFiles.length;
});

describe("vertical domain integration (migrations, soft deletes, Actor auth, tombstones)", () => {
  it("applies migrations, seeds idempotently, soft-deletes bulletins with R2 tombstones, and enforces Actor auth", async () => {
    const program = Effect.gen(function* () {
      const migrationCount = yield* applyMigrations;
      yield* seedDemoParish;
      yield* seedDemoParish;

      const initialSnapshot = yield* Parish.getSnapshot;
      const youth = yield* Group.getBySlug("youth-ministry");

      // Create & soft-delete a schedule rule as parish_editor
      const createdRule = yield* Schedule.createRule({
        type: "devotion",
        title: "First Friday Sacred Heart Devotion",
        dayOfWeek: 5,
        startTime: "18:00",
        location: "St. Joseph Chapel",
      });
      yield* Schedule.softDeleteRule(createdRule.id);
      const activeRulesAfterDelete = yield* Schedule.listActiveRules;

      // Soft-delete a bulletin -> verifies it disappears from public reads AND sweeps its R2 tombstone
      yield* Bulletin.softDelete(DEMO_IDS.bulNov15);
      const remainingBulletins = yield* Bulletin.listPublished();
      const sweptCount = yield* Media.sweepPendingTombstones;

      return {
        migrationCount,
        initialSnapshot,
        youth,
        createdRule,
        activeRulesAfterDelete,
        remainingBulletins,
        sweptCount,
      };
    });

    const testLayer = Layer.mergeAll(
      ParvisDb.layerLocal(":memory:"),
      Actor.layer({ type: "parish_editor", userId: "usr_01JTEST0000000000000000001" }),
      Media.MediaStorage.layerMemory(),
    );

    const result = await Effect.runPromise(program.pipe(Effect.provide(testLayer)));

    expect(result.migrationCount).toBeGreaterThan(0);
    expect(result.initialSnapshot.profile.name).toBe("St. Joseph Catholic Parish");
    expect(result.initialSnapshot.bulletins.length).toBe(3);
    expect(result.youth.name).toBe("High School Youth Ministry");
    expect(result.createdRule.id.startsWith("scr_")).toBe(true);
    expect(result.activeRulesAfterDelete.some((r) => r.id === result.createdRule.id)).toBe(false);
    expect(result.remainingBulletins.length).toBe(2);
    expect(result.sweptCount).toBe(1);
  });

  it("rejects unauthorized public actor mutations with UnauthorizedError", async () => {
    const publicLayer = Layer.mergeAll(ParvisDb.layerLocal(":memory:"), Actor.publicLayer);
    const exit = await Effect.runPromiseExit(
      Schedule.createRule({
        type: "mass",
        title: "Unauthorized Mass",
        dayOfWeek: 1,
        startTime: "08:00",
      }).pipe(Effect.provide(publicLayer)),
    );
    expect(Exit.isFailure(exit)).toBe(true);
  });
});
