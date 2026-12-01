import * as Data from "effect/Data";

/**
 * Typed domain errors for the Parvis backend.
 * Every error is a yieldable `Data.TaggedError` so callers handle failure modes
 * exhaustively with `Effect.catchTag` / `Effect.catchTags`.
 */

export class DatabaseError extends Data.TaggedError("@parvis/core/DatabaseError")<{
  readonly operation: string;
  readonly cause: unknown;
}> {}

export class ParishNotFoundError extends Data.TaggedError("@parvis/core/ParishNotFoundError")<{
  readonly parishId: string;
}> {}

export class GroupNotFoundError extends Data.TaggedError("@parvis/core/GroupNotFoundError")<{
  readonly slug: string;
}> {}

export class TenantNotFoundError extends Data.TaggedError("@parvis/core/TenantNotFoundError")<{
  readonly hostname: string;
}> {}

export class InvalidIsoDateError extends Data.TaggedError("@parvis/core/InvalidIsoDateError")<{
  readonly input: string;
}> {}

export class AuthConfigError extends Data.TaggedError("@parvis/core/AuthConfigError")<{
  readonly message: string;
}> {}
