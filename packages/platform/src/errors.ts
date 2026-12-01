import * as Data from "effect/Data";

export class PlatformDbError extends Data.TaggedError("@parvis/platform/PlatformDbError")<{
  readonly operation: string;
  readonly cause: unknown;
}> {}

export class PlatformTenantNotFoundError extends Data.TaggedError(
  "@parvis/platform/PlatformTenantNotFoundError",
)<{
  readonly slugOrId: string;
}> {}

export class TenantSlugTakenError extends Data.TaggedError(
  "@parvis/platform/TenantSlugTakenError",
)<{
  readonly slug: string;
}> {}

export class ProvisioningError extends Data.TaggedError("@parvis/platform/ProvisioningError")<{
  readonly step: string;
  readonly cause: unknown;
}> {}

export class DomainRegistrationError extends Data.TaggedError(
  "@parvis/platform/DomainRegistrationError",
)<{
  readonly hostname: string;
  readonly cause: unknown;
}> {}
