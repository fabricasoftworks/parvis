import * as Data from "effect/Data";

/**
 * Typed domain errors for Parvis CMS.
 * Every error is a yieldable `Data.TaggedError` so callers handle failure modes
 * exhaustively with `Effect.catchTag` / `Effect.catchTags`.
 */

export class DatabaseError extends Data.TaggedError("@parvis/core/DatabaseError")<{
  readonly operation: string;
  readonly cause: unknown;
}> {}

export class StorageError extends Data.TaggedError("@parvis/core/StorageError")<{
  readonly operation: string;
  readonly key: string;
  readonly cause: unknown;
}> {}

export class UnauthorizedError extends Data.TaggedError("@parvis/core/UnauthorizedError")<{
  readonly message: string;
}> {}

export class ForbiddenError extends Data.TaggedError("@parvis/core/ForbiddenError")<{
  readonly action: string;
  readonly reason: string;
}> {}

export class ParishNotFoundError extends Data.TaggedError("@parvis/core/ParishNotFoundError")<{
  readonly parishId: string;
}> {}

export class GroupNotFoundError extends Data.TaggedError("@parvis/core/GroupNotFoundError")<{
  readonly slug: string;
}> {}

export class EntityNotFoundError extends Data.TaggedError("@parvis/core/EntityNotFoundError")<{
  readonly entity: string;
  readonly id: string;
}> {}

export class TenantNotFoundError extends Data.TaggedError("@parvis/core/TenantNotFoundError")<{
  readonly hostname: string;
}> {}

export class InvalidIsoDateError extends Data.TaggedError("@parvis/core/InvalidIsoDateError")<{
  readonly input: string;
}> {}
