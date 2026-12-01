import { and, asc, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { requireGroupAccess, requireParishEditor } from "../actor.ts";
import { ParvisDb, runDb, runDbExec } from "../drizzle/client.ts";
import { createID } from "../drizzle/id.ts";
import { EntityNotFoundError, GroupNotFoundError } from "../errors.ts";
import { groupCategoryValues, groups } from "./group.sql.ts";
import type { Group } from "./group.sql.ts";

export * from "./group.sql.ts";

export const CreateGroupInput = Schema.Struct({
  slug: Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)),
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(160)),
  category: Schema.optional(Schema.Literals(groupCategoryValues)),
  summary: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(400)))),
  descriptionMarkdown: Schema.optional(Schema.NullOr(Schema.String)),
  meetingSchedule: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(200)))),
  contactName: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(120)))),
  contactEmail: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(160)))),
  isPublic: Schema.optional(Schema.Boolean),
  subsiteEnabled: Schema.optional(Schema.Boolean),
});
export type CreateGroupInput = typeof CreateGroupInput.Type;

export const listPublic = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  return yield* runDb("group.listPublic", () =>
    db
      .select()
      .from(groups)
      .where(and(eq(groups.isPublic, true), isNull(groups.deletedAt)))
      .orderBy(asc(groups.name)),
  );
});

export const getBySlug = Effect.fn("group.getBySlug")(function* (slug: string) {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("group.getBySlug", () =>
    db
      .select()
      .from(groups)
      .where(and(eq(groups.slug, slug), isNull(groups.deletedAt)))
      .limit(1),
  );
  const found = rows[0];
  if (found === undefined) {
    return yield* new GroupNotFoundError({ slug });
  }
  return found;
});

export const create = Effect.fn("group.create")(function* (input: CreateGroupInput) {
  yield* requireParishEditor("group.create");
  const { db } = yield* ParvisDb;
  const now = new Date();
  const row: Group = {
    id: createID("group"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    slug: input.slug,
    name: input.name,
    category: input.category ?? "fellowship",
    summary: input.summary ?? null,
    descriptionMarkdown: input.descriptionMarkdown ?? null,
    meetingSchedule: input.meetingSchedule ?? null,
    contactName: input.contactName ?? null,
    contactEmail: input.contactEmail ?? null,
    isPublic: input.isPublic ?? true,
    subsiteEnabled: input.subsiteEnabled ?? false,
  };
  yield* runDbExec("group.create", () => db.insert(groups).values(row));
  return row;
});

export const setSubsiteEnabled = Effect.fn("group.setSubsiteEnabled")(function* (
  groupId: string,
  enabled: boolean,
) {
  yield* requireGroupAccess(groupId, "group.setSubsiteEnabled");
  const { db } = yield* ParvisDb;
  const existing = yield* runDb("group.find", () =>
    db
      .select()
      .from(groups)
      .where(and(eq(groups.id, groupId), isNull(groups.deletedAt)))
      .limit(1),
  );
  if (existing[0] === undefined) {
    return yield* new EntityNotFoundError({ entity: "group", id: groupId });
  }
  yield* runDbExec("group.setSubsiteEnabled", () =>
    db
      .update(groups)
      .set({ subsiteEnabled: enabled, updatedAt: new Date() })
      .where(eq(groups.id, groupId)),
  );
  return groupId;
});

export const softDelete = Effect.fn("group.softDelete")(function* (groupId: string) {
  yield* requireParishEditor("group.softDelete");
  const { db } = yield* ParvisDb;
  const existing = yield* runDb("group.find", () =>
    db
      .select()
      .from(groups)
      .where(and(eq(groups.id, groupId), isNull(groups.deletedAt)))
      .limit(1),
  );
  if (existing[0] === undefined) {
    return yield* new EntityNotFoundError({ entity: "group", id: groupId });
  }
  const now = new Date();
  yield* runDbExec("group.softDelete", () =>
    db
      .update(groups)
      .set({ deletedAt: now, updatedAt: now, isPublic: false })
      .where(eq(groups.id, groupId)),
  );
  return groupId;
});
