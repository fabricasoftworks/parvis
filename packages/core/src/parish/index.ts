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
import {
  churches,
  clergyStaff,
  ParishAddressSchema,
  ParishLinksSchema,
  parishProfile,
} from "./parish.sql.ts";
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

export const UpdateParishProfileInput = Schema.Struct({
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(160)),
  tagline: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(240)))),
  diocese: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(160)))),
  pastorName: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(120)))),
  address: Schema.optional(Schema.NullOr(ParishAddressSchema)),
  phone: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(40)))),
  email: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(160)))),
  officeHours: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(200)))),
  timezone: Schema.optional(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(64))),
  links: Schema.optional(Schema.NullOr(ParishLinksSchema)),
  liturgicalThemeAuto: Schema.optional(Schema.Boolean),
});
export type UpdateParishProfileInput = typeof UpdateParishProfileInput.Type;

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

export const clergyCategoryValues = ["clergy", "staff"] as const;
export type ClergyCategory = (typeof clergyCategoryValues)[number];

export const CreateClergyStaffInput = Schema.Struct({
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(120)),
  roleTitle: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(120)),
  category: Schema.optional(Schema.Literals(clergyCategoryValues)),
  bio: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(1000)))),
  email: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(160)))),
  phone: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(40)))),
  sortOrder: Schema.optional(Schema.Int),
  isPublic: Schema.optional(Schema.Boolean),
});
export type CreateClergyStaffInput = typeof CreateClergyStaffInput.Type;

export const getProfile = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("parish.getProfile", () =>
    db.select().from(parishProfile).where(eq(parishProfile.id, "primary")).limit(1),
  );
  return Option.fromNullishOr(rows[0]);
});

export const updateProfile = Effect.fn("parish.updateProfile")(function* (
  input: UpdateParishProfileInput,
) {
  yield* requireParishAdmin("parish.updateProfile");
  const maybeExisting = yield* getProfile;
  if (Option.isNone(maybeExisting)) {
    return yield* new ParishNotFoundError({ parishId: "primary" });
  }
  const existing = maybeExisting.value;
  const now = new Date();
  const updated: ParishProfile = {
    ...existing,
    name: input.name,
    tagline: input.tagline !== undefined ? input.tagline : existing.tagline,
    diocese: input.diocese !== undefined ? input.diocese : existing.diocese,
    pastorName: input.pastorName !== undefined ? input.pastorName : existing.pastorName,
    address: input.address !== undefined ? input.address : existing.address,
    phone: input.phone !== undefined ? input.phone : existing.phone,
    email: input.email !== undefined ? input.email : existing.email,
    officeHours: input.officeHours !== undefined ? input.officeHours : existing.officeHours,
    timezone: input.timezone ?? existing.timezone,
    links: input.links !== undefined ? input.links : existing.links,
    liturgicalThemeAuto: input.liturgicalThemeAuto ?? existing.liturgicalThemeAuto,
    updatedAt: now,
  };

  const { db } = yield* ParvisDb;
  yield* runDbExec("parish.updateProfile", () =>
    db
      .update(parishProfile)
      .set({
        name: updated.name,
        tagline: updated.tagline,
        diocese: updated.diocese,
        pastorName: updated.pastorName,
        address: updated.address,
        phone: updated.phone,
        email: updated.email,
        officeHours: updated.officeHours,
        timezone: updated.timezone,
        links: updated.links,
        liturgicalThemeAuto: updated.liturgicalThemeAuto,
        updatedAt: now,
      })
      .where(eq(parishProfile.id, "primary")),
  );
  return updated;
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

export const softDeleteChurch = Effect.fn("parish.softDeleteChurch")(function* (churchId: string) {
  yield* requireParishAdmin("parish.softDeleteChurch");
  const { db } = yield* ParvisDb;
  const existing = yield* runDb("parish.findChurch", () =>
    db
      .select()
      .from(churches)
      .where(and(eq(churches.id, churchId), isNull(churches.deletedAt)))
      .limit(1),
  );
  if (existing[0] === undefined) {
    return yield* new EntityNotFoundError({ entity: "church", id: churchId });
  }
  const now = new Date();
  yield* runDbExec("parish.softDeleteChurch", () =>
    db.update(churches).set({ deletedAt: now, updatedAt: now }).where(eq(churches.id, churchId)),
  );
  return churchId;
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

export const createClergyStaff = Effect.fn("parish.createClergyStaff")(function* (
  input: CreateClergyStaffInput,
) {
  yield* requireParishAdmin("parish.createClergyStaff");
  const { db } = yield* ParvisDb;
  const now = new Date();
  const row: ClergyStaffMember = {
    id: createID("clergyStaff"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    name: input.name,
    roleTitle: input.roleTitle,
    category: input.category ?? "staff",
    bio: input.bio ?? null,
    email: input.email ?? null,
    phone: input.phone ?? null,
    photoUrl: null,
    sortOrder: input.sortOrder ?? 0,
    isPublic: input.isPublic ?? true,
  };
  yield* runDbExec("parish.createClergyStaff", () => db.insert(clergyStaff).values(row));
  return row;
});

export const softDeleteClergyStaff = Effect.fn("parish.softDeleteClergyStaff")(function* (
  memberId: string,
) {
  yield* requireParishAdmin("parish.softDeleteClergyStaff");
  const { db } = yield* ParvisDb;
  const existing = yield* runDb("parish.findClergyStaff", () =>
    db
      .select()
      .from(clergyStaff)
      .where(and(eq(clergyStaff.id, memberId), isNull(clergyStaff.deletedAt)))
      .limit(1),
  );
  if (existing[0] === undefined) {
    return yield* new EntityNotFoundError({ entity: "clergyStaff", id: memberId });
  }
  const now = new Date();
  yield* runDbExec("parish.softDeleteClergyStaff", () =>
    db
      .update(clergyStaff)
      .set({ deletedAt: now, updatedAt: now, isPublic: false })
      .where(eq(clergyStaff.id, memberId)),
  );
  return memberId;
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
