import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TenantResolver } from "@parvis/core/tenant";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import { describe, expect, it } from "vitest";
import { PlatformDb } from "./drizzle/client.ts";
import { PlatformDbError } from "./errors.ts";
import {
  CloudflareDomains,
  provisionTenant,
  TenantRoutingCache,
  TursoProvisioner,
} from "./provisioner/index.ts";
import * as PlatformTenant from "./tenant/index.ts";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(currentDir, "../migrations");

const applyPlatformMigrations = Effect.gen(function* () {
  const { rawClient } = yield* PlatformDb;
  if (rawClient === undefined) {
    return yield* new PlatformDbError({
      operation: "applyPlatformMigrations",
      cause: "Expected raw libSQL client in test layer",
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
        catch: (cause) => new PlatformDbError({ operation: `migrate:${file}`, cause }),
      }),
    );
  }

  return sqlFiles.length;
});

describe("@parvis/platform tenant provisioning & multi-tenant routing", () => {
  it("provisions an isolated parish/pastorate tenant and publishes KV route consumable by @parvis/core TenantResolver", async () => {
    const program = Effect.gen(function* () {
      const migrationCount = yield* applyPlatformMigrations;

      const provisioned = yield* provisionTenant({
        slug: "holy-family-pastorate",
        name: "Holy Family Tri-County Pastorate",
        kind: "pastorate",
        dioceseName: "Diocese of New Ulm",
        hostname: "holyfamily.parvis.church",
        plan: "free",
      });

      const overview = yield* PlatformTenant.getOverview;

      // Verify @parvis/core's TenantResolver consumes the published route directly
      const resolver = yield* TenantResolver;
      const resolvedTenant = yield* resolver.resolve(
        new Request("https://holyfamily.parvis.church/mass-times"),
      );

      // Duplicate slug should fail cleanly with TenantSlugTakenError
      const duplicateExit = yield* Effect.exit(
        provisionTenant({
          slug: "holy-family-pastorate",
          name: "Duplicate",
          hostname: "dup.parvis.church",
        }),
      );

      return { migrationCount, provisioned, overview, resolvedTenant, duplicateExit };
    });

    const cacheLayer = TenantRoutingCache.layerMemory();
    const resolverLayer = Layer.unwrap(
      Effect.gen(function* () {
        const cache = yield* TenantRoutingCache;
        return TenantResolver.layerMultiTenantTurso((host) => cache.lookupByHost(host));
      }),
    ).pipe(Layer.provide(cacheLayer));

    const testLayer = Layer.mergeAll(
      PlatformDb.layerLocal(":memory:"),
      TursoProvisioner.layerMock(),
      CloudflareDomains.layerMock(),
      cacheLayer,
      resolverLayer,
    );

    const result = await Effect.runPromise(program.pipe(Effect.provide(testLayer)));

    expect(result.migrationCount).toBeGreaterThan(0);
    expect(result.provisioned.tenant.id.startsWith("tnt_")).toBe(true);
    expect(result.provisioned.domain.id.startsWith("dom_")).toBe(true);
    expect(result.overview.tenants).toHaveLength(1);
    expect(result.overview.recentMigrations).toHaveLength(1);
    expect(result.resolvedTenant.parishId).toBe(result.provisioned.tenant.id);
    expect(result.resolvedTenant.hostname).toBe("holyfamily.parvis.church");
    expect(Exit.isFailure(result.duplicateExit)).toBe(true);
  });
});
