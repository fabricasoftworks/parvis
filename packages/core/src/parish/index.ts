import { and, asc, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { requireParishAdmin } from "../actor.ts";
import * as Bulletin from "../bulletin/index.ts";
import * as Content from "../content/index.ts";
import { ParvisDb, runDb, runDbExec } from "../drizzle/client.ts";
import { createID } from "../drizzle/id.ts";
import { EntityNotFoundError, ParishNotFoundError } from "../errors.ts";
import * as Group from "../group/index.ts";
import * as Schedule from "../schedule/index.ts";
import { churches, clergyStaff, ParishAddressSchema, parishProfile } from "./parish.sql.ts";
import type { Church, ClergyStaffMember, ParishProfile } from "./parish.sql.ts";

export * from "./parish.sql.ts";

export interface ParishSnapshot {
  readonly profile: ParishProfile;
  readonly churches: ReadonlyArray<Church>;
  readonly scheduleRules: ReadonlyArray<Schedule.ScheduleRule>;
  readonly scheduleOverrides: ReadonlyArray<Schedule.ScheduleOverride>;
  readonly bulletins: ReadonlyArray<Bulletin.Bulletin>;
  readonly announcements: ReadonlyArray<Content.Announcement>;
  readonly groups: ReadonlyArray<Group.Group>;
  readonly clergyStaff: ReadonlyArray<ClergyStaffMember>;
  readonly pages: ReadonlyArray<Content.Page>;
}

export const CreateChurchInput = Schema.Struct({
  slug: Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)),
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(160)),
  shortName: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(60)))),
  address: Schema.optional(Schema.NullOr(ParishAddressSchema)),
  phone: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(40)))),
  livestreamUrl: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(240)))),
  isPrimary: Schema.optional(Schema.Boolean),
  sortOrder: Schema.optional(Schema.Int),
});
export type CreateChurchInput = typeof CreateChurchInput.Type;

export const getProfile = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("parish.getProfile", () =>
    db.select().from(parishProfile).where(eq(parishProfile.id, "primary")).limit(1),
  );
  return Option.fromNullishOr(rows[0]);
});

export const listChurches = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  return yield* runDb("parish.listChurches", () =>
    db
      .select()
      .from(churches)
      .where(isNull(churches.deletedAt))
      .orderBy(asc(churches.sortOrder), asc(churches.name)),
  );
});

export const getChurchBySlug = Effect.fn("parish.getChurchBySlug")(function* (slug: string) {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("parish.getChurchBySlug", () =>
    db
      .select()
      .from(churches)
      .where(and(eq(churches.slug, slug), isNull(churches.deletedAt)))
      .limit(1),
  );
  const found = rows[0];
  if (found === undefined) {
    return yield* new EntityNotFoundError({ entity: "church", id: slug });
  }
  return found;
});

export const createChurch = Effect.fn("parish.createChurch")(function* (input: CreateChurchInput) {
  yield* requireParishAdmin("parish.createChurch");
  const { db } = yield* ParvisDb;
  const now = new Date();
  const row: Church = {
    id: createID("church"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    slug: input.slug,
    name: input.name,
    shortName: input.shortName ?? null,
    address: input.address ?? null,
    phone: input.phone ?? null,
    livestreamUrl: input.livestreamUrl ?? null,
    isPrimary: input.isPrimary ?? false,
    sortOrder: input.sortOrder ?? 0,
  };
  yield* runDbExec("parish.createChurch", () => db.insert(churches).values(row));
  return row;
});

export const listPublicClergyStaff = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  return yield* runDb("parish.listPublicClergyStaff", () =>
    db
      .select()
      .from(clergyStaff)
      .where(and(eq(clergyStaff.isPublic, true), isNull(clergyStaff.deletedAt)))
      .orderBy(asc(clergyStaff.sortOrder), asc(clergyStaff.name)),
  );
});

/**
 * Load a complete, soft-delete-filtered snapshot of the parish (or multi-church pastorate).
 */
export const getSnapshot = Effect.gen(function* () {
  const maybeProfile = yield* getProfile;
  if (Option.isNone(maybeProfile)) {
    return yield* new ParishNotFoundError({ parishId: "primary" });
  }

  const [
    parishChurches,
    rules,
    overrides,
    publishedBulletins,
    parishAnnouncements,
    publicGroups,
    staff,
    parishPages,
  ] = yield* Effect.all(
    [
      listChurches,
      Schedule.listActiveRules,
      Schedule.listOverrides,
      Bulletin.listPublished(),
      Content.listParishAnnouncements,
      Group.listPublic,
      listPublicClergyStaff,
      Content.listPublishedParishPages,
    ],
    { concurrency: "unbounded" },
  );

  return {
    profile: maybeProfile.value,
    churches: parishChurches,
    scheduleRules: rules,
    scheduleOverrides: overrides,
    bulletins: publishedBulletins,
    announcements: parishAnnouncements,
    groups: publicGroups,
    clergyStaff: staff,
    pages: parishPages,
  } satisfies ParishSnapshot;
});
