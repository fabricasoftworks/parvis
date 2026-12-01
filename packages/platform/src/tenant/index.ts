import { and, asc, desc, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import { PlatformDb, runPlatformDb } from "../drizzle/client.ts";
import { PlatformTenantNotFoundError } from "../errors.ts";
import { migrationRuns, tenantDomains, tenants } from "./tenant.sql.ts";
import type { MigrationRun, Tenant, TenantDomain } from "./tenant.sql.ts";

export * from "./tenant.sql.ts";

export interface PlatformOverview {
  readonly tenants: ReadonlyArray<Tenant>;
  readonly domains: ReadonlyArray<TenantDomain>;
  readonly recentMigrations: ReadonlyArray<MigrationRun>;
}

export const listTenants = Effect.gen(function* () {
  const { db } = yield* PlatformDb;
  return yield* runPlatformDb("platform.listTenants", () =>
    db.select().from(tenants).where(isNull(tenants.deletedAt)).orderBy(asc(tenants.name)),
  );
});

export const listDomains = Effect.gen(function* () {
  const { db } = yield* PlatformDb;
  return yield* runPlatformDb("platform.listDomains", () =>
    db
      .select()
      .from(tenantDomains)
      .where(isNull(tenantDomains.deletedAt))
      .orderBy(asc(tenantDomains.hostname), asc(tenantDomains.pathPrefix)),
  );
});

export const listRecentMigrations = Effect.gen(function* () {
  const { db } = yield* PlatformDb;
  return yield* runPlatformDb("platform.listRecentMigrations", () =>
    db.select().from(migrationRuns).orderBy(desc(migrationRuns.appliedAt)).limit(25),
  );
});

export const getTenantBySlug = Effect.fn("platform.getTenantBySlug")(function* (slug: string) {
  const { db } = yield* PlatformDb;
  const rows = yield* runPlatformDb("platform.getTenantBySlug", () =>
    db
      .select()
      .from(tenants)
      .where(and(eq(tenants.slug, slug), isNull(tenants.deletedAt)))
      .limit(1),
  );
  const found = rows[0];
  if (found === undefined) {
    return yield* new PlatformTenantNotFoundError({ slugOrId: slug });
  }
  return found;
});

export const getOverview = Effect.gen(function* () {
  const [allTenants, allDomains, recentMigrations] = yield* Effect.all(
    [listTenants, listDomains, listRecentMigrations],
    { concurrency: "unbounded" },
  );
  return {
    tenants: allTenants,
    domains: allDomains,
    recentMigrations,
  } satisfies PlatformOverview;
});
