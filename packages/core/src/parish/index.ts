import { and, asc, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Bulletin from "../bulletin/index.ts";
import * as Content from "../content/index.ts";
import { ParvisDb, runDb } from "../drizzle/client.ts";
import { ParishNotFoundError } from "../errors.ts";
import * as Group from "../group/index.ts";
import * as Schedule from "../schedule/index.ts";
import {
  clergyStaff,
  parishProfile,
  type ClergyStaffMember,
  type ParishProfile,
} from "./parish.sql.ts";

export * from "./parish.sql.ts";

export interface ParishSnapshot {
  readonly profile: ParishProfile;
  readonly scheduleRules: readonly Schedule.ScheduleRule[];
  readonly scheduleOverrides: readonly Schedule.ScheduleOverride[];
  readonly bulletins: readonly Bulletin.Bulletin[];
  readonly announcements: readonly Content.Announcement[];
  readonly groups: readonly Group.Group[];
  readonly clergyStaff: readonly ClergyStaffMember[];
  readonly pages: readonly Content.Page[];
}

export const getProfile = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("parish.getProfile", () =>
    db.select().from(parishProfile).where(eq(parishProfile.id, "primary")).limit(1),
  );
  return Option.fromNullishOr(rows[0]);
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
 * Load a complete, soft-delete-filtered snapshot of the parish across all vertical domains.
 */
export const getSnapshot = Effect.gen(function* () {
  const maybeProfile = yield* getProfile;
  if (Option.isNone(maybeProfile)) {
    return yield* new ParishNotFoundError({ parishId: "primary" });
  }

  const [
    rules,
    overrides,
    publishedBulletins,
    parishAnnouncements,
    publicGroups,
    staff,
    parishPages,
  ] = yield* Effect.all(
    [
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
    scheduleRules: rules,
    scheduleOverrides: overrides,
    bulletins: publishedBulletins,
    announcements: parishAnnouncements,
    groups: publicGroups,
    clergyStaff: staff,
    pages: parishPages,
  } satisfies ParishSnapshot;
});
