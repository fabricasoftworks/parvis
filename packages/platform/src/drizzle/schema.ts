import * as tenant from "../tenant/tenant.sql.ts";

export const platformSchema = {
  tenants: tenant.tenants,
  tenantDomains: tenant.tenantDomains,
  migrationRuns: tenant.migrationRuns,
};
