import type { HostedTenantRecord } from "@parvis/core/tenant";
import { and, eq, isNull } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { PlatformDb, runPlatformDb, runPlatformDbExec } from "../drizzle/client.ts";
import { createPlatformID } from "../drizzle/id.ts";
import { ProvisioningError, TenantSlugTakenError } from "../errors.ts";
import type { DomainRegistrationError } from "../errors.ts";
import {
  migrationRuns,
  tenantDomains,
  tenantKindValues,
  tenantPlanValues,
  tenants,
} from "../tenant/tenant.sql.ts";
import type { Tenant, TenantDomain } from "../tenant/tenant.sql.ts";

export interface ProvisionedTursoDatabase {
  readonly dbName: string;
  readonly url: string;
  readonly tokenRef: string;
}

export interface TursoProvisionerShape {
  readonly createDatabase: (
    slug: string,
  ) => Effect.Effect<ProvisionedTursoDatabase, ProvisioningError>;
  readonly applyCoreMigrations: (
    dbUrl: string,
    targetVersion: string,
  ) => Effect.Effect<void, ProvisioningError>;
}

export class TursoProvisioner extends Context.Service<TursoProvisioner, TursoProvisionerShape>()(
  "@parvis/platform/provisioner/TursoProvisioner",
) {
  static layerMock = (orgSlug = "parvis"): Layer.Layer<TursoProvisioner> =>
    Layer.succeed(TursoProvisioner, {
      createDatabase: (slug: string) =>
        Effect.succeed({
          dbName: `parvis-${slug}`,
          url: `libsql://parvis-${slug}-${orgSlug}.turso.io`,
          tokenRef: `turso:token:${slug}`,
        }),
      applyCoreMigrations: () => Effect.void,
    });
}

export interface RegisteredHostname {
  readonly cloudflareHostnameId: string;
  readonly verificationStatus: "pending" | "verified";
  readonly sslStatus: "pending" | "verified";
}

export interface CloudflareDomainsShape {
  readonly registerCustomHostname: (
    hostname: string,
  ) => Effect.Effect<RegisteredHostname, DomainRegistrationError>;
}

export class CloudflareDomains extends Context.Service<CloudflareDomains, CloudflareDomainsShape>()(
  "@parvis/platform/provisioner/CloudflareDomains",
) {
  static layerMock = (): Layer.Layer<CloudflareDomains> =>
    Layer.succeed(CloudflareDomains, {
      registerCustomHostname: (hostname: string) =>
        Effect.succeed({
          cloudflareHostnameId: `cf_host_${hostname.replaceAll(".", "_")}`,
          verificationStatus: "verified",
          sslStatus: "verified",
        }),
    });
}

export interface TenantRoutingCacheShape {
  readonly publishRoute: (
    hostname: string,
    record: HostedTenantRecord,
  ) => Effect.Effect<void, ProvisioningError>;
  readonly lookupByHost: (hostname: string) => Effect.Effect<Option.Option<HostedTenantRecord>>;
}

const HostedTenantRecordSchema = Schema.Struct({
  parishId: Schema.String,
  tursoUrl: Schema.String,
  tursoAuthToken: Schema.optional(Schema.String),
  mediaBaseUrl: Schema.String,
  mediaPrefix: Schema.String,
});

const decodeRouteJson = Schema.decodeUnknownOption(Schema.fromJsonString(HostedTenantRecordSchema));

/**
 * Edge routing cache mapping `Host` -> `HostedTenantRecord` for `@parvis/core/tenant`'s
 * `TenantResolver.layerMultiTenantTurso`. Backed by Cloudflare KV in production.
 */
export class TenantRoutingCache extends Context.Service<
  TenantRoutingCache,
  TenantRoutingCacheShape
>()("@parvis/platform/provisioner/TenantRoutingCache") {
  static layerKV = (kv: KVNamespace): Layer.Layer<TenantRoutingCache> =>
    Layer.succeed(TenantRoutingCache, {
      publishRoute: Effect.fn("TenantRoutingCache.kv.publishRoute")(function* (
        hostname: string,
        record: HostedTenantRecord,
      ) {
        const key = `host:${hostname.toLowerCase()}`;
        yield* Effect.tryPromise({
          try: () => kv.put(key, JSON.stringify(record)),
          catch: (cause) => new ProvisioningError({ step: "kv.publishRoute", cause }),
        });
      }),
      lookupByHost: (hostname: string) =>
        Effect.tryPromise({
          try: () => kv.get(`host:${hostname.toLowerCase()}`),
          catch: () => null,
        }).pipe(
          Effect.orElseSucceed(() => null),
          Effect.map((raw) => (raw === null ? Option.none() : decodeRouteJson(raw))),
        ),
    });

  static layerMemory = (): Layer.Layer<TenantRoutingCache> =>
    Layer.sync(TenantRoutingCache, () => {
      const map = new Map<string, HostedTenantRecord>();
      return {
        publishRoute: (hostname: string, record: HostedTenantRecord) =>
          Effect.sync(() => {
            map.set(hostname.toLowerCase(), record);
          }),
        lookupByHost: (hostname: string) =>
          Effect.sync(() => Option.fromNullishOr(map.get(hostname.toLowerCase()))),
      };
    });
}

export const ProvisionTenantInput = Schema.Struct({
  slug: Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)),
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(160)),
  kind: Schema.optional(Schema.Literals(tenantKindValues)),
  dioceseName: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(160)))),
  hostname: Schema.String.check(Schema.isMinLength(3), Schema.isMaxLength(253)),
  pathPrefix: Schema.optional(
    Schema.NullOr(Schema.String.check(Schema.isPattern(/^\/[a-z0-9-]+$/))),
  ),
  plan: Schema.optional(Schema.Literals(tenantPlanValues)),
  mediaBaseUrl: Schema.optional(Schema.String),
  targetSchemaVersion: Schema.optional(Schema.String),
});
export type ProvisionTenantInput = typeof ProvisionTenantInput.Type;

export interface ProvisionTenantResult {
  readonly tenant: Tenant;
  readonly domain: TenantDomain;
}

/**
 * End-to-end Effect workflow to onboard a new parish, pastorate, or diocesan tenant:
 * 1. Verify slug uniqueness
 * 2. Provision an isolated Turso database
 * 3. Apply `@parvis/core` SQLite migrations & record an append-only migration run
 * 4. Register the custom hostname (or shared-domain path route) via Cloudflare for SaaS
 * 5. Publish the host -> Turso routing record to Cloudflare KV
 */
export const provisionTenant = Effect.fn("platform.provisionTenant")(function* (
  input: ProvisionTenantInput,
) {
  const { db } = yield* PlatformDb;
  const turso = yield* TursoProvisioner;
  const cfDomains = yield* CloudflareDomains;
  const routingCache = yield* TenantRoutingCache;

  const existing = yield* runPlatformDb("platform.checkSlug", () =>
    db
      .select()
      .from(tenants)
      .where(and(eq(tenants.slug, input.slug), isNull(tenants.deletedAt)))
      .limit(1),
  );
  if (existing[0] !== undefined) {
    return yield* new TenantSlugTakenError({ slug: input.slug });
  }

  const provisionedDb = yield* turso.createDatabase(input.slug);
  const schemaVersion = input.targetSchemaVersion ?? "0000";
  yield* turso.applyCoreMigrations(provisionedDb.url, schemaVersion);

  const registeredDomain = yield* cfDomains.registerCustomHostname(input.hostname);
  const now = new Date();
  const tenantId = createPlatformID("tenant");
  const r2Prefix = `tenants/${input.slug}/`;

  const tenantRow: Tenant = {
    id: tenantId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    slug: input.slug,
    name: input.name,
    kind: input.kind ?? "parish",
    dioceseName: input.dioceseName ?? null,
    tursoDbName: provisionedDb.dbName,
    tursoUrl: provisionedDb.url,
    tursoTokenRef: provisionedDb.tokenRef,
    r2Prefix,
    status: "active",
    plan: input.plan ?? "free",
    coreSchemaVersion: schemaVersion,
  };

  const domainRow: TenantDomain = {
    id: createPlatformID("domain"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    tenantId,
    hostname: input.hostname.toLowerCase(),
    pathPrefix: input.pathPrefix ?? null,
    cloudflareHostnameId: registeredDomain.cloudflareHostnameId,
    verificationStatus: registeredDomain.verificationStatus,
    sslStatus: registeredDomain.sslStatus,
    isPrimary: true,
  };

  yield* runPlatformDbExec("platform.insertTenant", () => db.insert(tenants).values(tenantRow));
  yield* runPlatformDbExec("platform.insertDomain", () =>
    db.insert(tenantDomains).values(domainRow),
  );
  yield* runPlatformDbExec("platform.recordMigrationRun", () =>
    db.insert(migrationRuns).values({
      id: createPlatformID("migrationRun"),
      tenantId,
      targetVersion: schemaVersion,
      status: "applied",
      errorMessage: null,
      appliedAt: now,
    }),
  );

  yield* routingCache.publishRoute(domainRow.hostname, {
    parishId: tenantId,
    tursoUrl: provisionedDb.url,
    mediaBaseUrl: input.mediaBaseUrl ?? `https://media.parvis.church/${input.slug}`,
    mediaPrefix: r2Prefix,
  });

  return { tenant: tenantRow, domain: domainRow } satisfies ProvisionTenantResult;
});
