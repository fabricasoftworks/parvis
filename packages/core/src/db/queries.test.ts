import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { describe, expect, it } from "vitest";
import { DatabaseError } from "../errors.ts";
import { seedDemoParish } from "../seed.ts";
import { ParvisDb } from "./client.ts";
import { ParishRepository } from "./queries.ts";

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

describe("SQLite migrations & Effect ParishRepository", () => {
  it("applies generated SQLite migrations, seeds idempotently, and queries full parish snapshot", async () => {
    const program = Effect.gen(function* () {
      const migrationCount = yield* applyMigrations;
      // Seed twice to verify idempotency
      yield* seedDemoParish;
      yield* seedDemoParish;

      const repo = yield* ParishRepository;
      const snapshot = yield* repo.getSnapshot;
      const youth = yield* repo.getGroupBySlug("youth-ministry");
      return { migrationCount, snapshot, youth };
    });

    const dbLayer = ParvisDb.layerLocal(":memory:");
    const testLayer = Layer.merge(dbLayer, ParishRepository.layer.pipe(Layer.provide(dbLayer)));

    const { migrationCount, snapshot, youth } = await Effect.runPromise(
      program.pipe(Effect.provide(testLayer)),
    );

    expect(migrationCount).toBeGreaterThan(0);
    expect(snapshot.profile.name).toBe("St. Joseph Catholic Parish");
    expect(snapshot.scheduleRules.length).toBeGreaterThanOrEqual(8);
    expect(snapshot.bulletins.length).toBe(3);
    expect(snapshot.groups.length).toBe(3);
    expect(youth.name).toBe("High School Youth Ministry");
    expect(youth.subsiteEnabled).toBe(true);
  });
});
