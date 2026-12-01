import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { id, prefixedID, timestampColumn, timestamps } from "../drizzle/types.ts";

export const tenantKindValues = ["parish", "pastorate", "diocese"] as const;
export type TenantKind = (typeof tenantKindValues)[number];

export const tenantStatusValues = ["provisioning", "active", "suspended"] as const;
export type TenantStatus = (typeof tenantStatusValues)[number];

export const tenantPlanValues = ["free", "supporter", "self_hosted"] as const;
export type TenantPlan = (typeof tenantPlanValues)[number];

export const domainVerificationStatusValues = ["pending", "verified", "failed"] as const;
export type DomainVerificationStatus = (typeof domainVerificationStatusValues)[number];

/**
 * Isolated Parvis parish or multi-church pastorate hosted on this Console instance
 * (either the parvis.church non-profit host or a self-hosted Diocesan Console).
 */
export const tenants = sqliteTable(
  "tenants",
  {
    ...id("tenant"),
    ...timestamps,
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    kind: text("kind", { enum: tenantKindValues }).notNull().default("parish"),
    dioceseName: text("diocese_name"),
    tursoDbName: text("turso_db_name").notNull(),
    tursoUrl: text("turso_url").notNull(),
    /** Reference key for encrypted/stored DB token (never store raw secrets in logs) */
    tursoTokenRef: text("turso_token_ref"),
    r2Prefix: text("r2_prefix").notNull(),
    status: text("status", { enum: tenantStatusValues }).notNull().default("provisioning"),
    plan: text("plan", { enum: tenantPlanValues }).notNull().default("free"),
    coreSchemaVersion: text("core_schema_version").notNull().default("0000"),
  },
  (table) => [
    uniqueIndex("tenants_slug_active_uidx")
      .on(table.slug)
      .where(sql`${table.deletedAt} is null`),
    check("tenants_kind_chk", sql`${table.kind} in ('parish', 'pastorate', 'diocese')`),
    check("tenants_status_chk", sql`${table.status} in ('provisioning', 'active', 'suspended')`),
    check("tenants_plan_chk", sql`${table.plan} in ('free', 'supporter', 'self_hosted')`),
  ],
);

/**
 * Domain & optional path-prefix routing entries for a tenant.
 * Supports both:
 * - Dedicated custom domains (`stjoseph.org` / `stjoseph.parvis.church`, `pathPrefix = null`)
 * - Shared diocesan domains with per-parish path prefixes (`diocese.org` + `/st-mary`)
 */
export const tenantDomains = sqliteTable(
  "tenant_domains",
  {
    ...id("domain"),
    ...timestamps,
    tenantId: prefixedID("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    hostname: text("hostname").notNull(),
    /** Optional path prefix (e.g. "/st-mary") for multi-parish shared-domain setups */
    pathPrefix: text("path_prefix"),
    cloudflareHostnameId: text("cloudflare_hostname_id"),
    verificationStatus: text("verification_status", { enum: domainVerificationStatusValues })
      .notNull()
      .default("pending"),
    sslStatus: text("ssl_status", { enum: domainVerificationStatusValues })
      .notNull()
      .default("pending"),
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
  },
  (table) => [
    index("tenant_domains_tenant_idx").on(table.tenantId),
    index("tenant_domains_hostname_idx").on(table.hostname),
    uniqueIndex("tenant_domains_route_active_uidx")
      .on(table.hostname, table.pathPrefix)
      .where(sql`${table.deletedAt} is null`),
    check(
      "tenant_domains_verif_chk",
      sql`${table.verificationStatus} in ('pending', 'verified', 'failed')`,
    ),
    check("tenant_domains_ssl_chk", sql`${table.sslStatus} in ('pending', 'verified', 'failed')`),
  ],
);

/**
 * Append-only ULID log of `@parvis/core` SQLite migrations applied to each tenant database.
 */
export const migrationRuns = sqliteTable(
  "migration_runs",
  {
    ...id("migrationRun"),
    tenantId: prefixedID("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    targetVersion: text("target_version").notNull(),
    status: text("status", { enum: ["applied", "failed"] }).notNull(),
    errorMessage: text("error_message"),
    appliedAt: timestampColumn("applied_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("migration_runs_tenant_idx").on(table.tenantId)],
);

export type Tenant = typeof tenants.$inferSelect;
export type TenantDomain = typeof tenantDomains.$inferSelect;
export type MigrationRun = typeof migrationRuns.$inferSelect;
