import { asc, desc, eq, isNull } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { DatabaseError, GroupNotFoundError, ParishNotFoundError } from "../errors.ts";
import { ParvisDb } from "./client.ts";
import {
  announcements,
  bulletins,
  clergyStaff,
  groups,
  pages,
  parishProfile,
  scheduleOverrides,
  scheduleRules,
  type Announcement,
  type Bulletin,
  type ClergyStaffMember,
  type Group,
  type Page,
  type ParishProfile,
  type ScheduleOverride,
  type ScheduleRule,
} from "./schema.ts";

export interface ParishSnapshot {
  readonly profile: ParishProfile;
  readonly scheduleRules: readonly ScheduleRule[];
  readonly scheduleOverrides: readonly ScheduleOverride[];
  readonly bulletins: readonly Bulletin[];
  readonly announcements: readonly Announcement[];
  readonly groups: readonly Group[];
  readonly clergyStaff: readonly ClergyStaffMember[];
  readonly pages: readonly Page[];
}

export interface ParishRepositoryShape {
  readonly getProfile: Effect.Effect<Option.Option<ParishProfile>, DatabaseError>;
  readonly listActiveScheduleRules: Effect.Effect<readonly ScheduleRule[], DatabaseError>;
  readonly listScheduleOverrides: Effect.Effect<readonly ScheduleOverride[], DatabaseError>;
  readonly listPublishedBulletins: (
    limit?: number,
  ) => Effect.Effect<readonly Bulletin[], DatabaseError>;
  readonly listParishAnnouncements: Effect.Effect<readonly Announcement[], DatabaseError>;
  readonly listPublicGroups: Effect.Effect<readonly Group[], DatabaseError>;
  readonly getGroupBySlug: (
    slug: string,
  ) => Effect.Effect<Group, DatabaseError | GroupNotFoundError>;
  readonly listPublicClergyStaff: Effect.Effect<readonly ClergyStaffMember[], DatabaseError>;
  readonly listPublishedParishPages: Effect.Effect<readonly Page[], DatabaseError>;
  readonly getSnapshot: Effect.Effect<ParishSnapshot, DatabaseError | ParishNotFoundError>;
}

const runQuery = <A>(operation: string, thunk: () => Promise<A>): Effect.Effect<A, DatabaseError> =>
  Effect.tryPromise({
    try: thunk,
    catch: (cause) => new DatabaseError({ operation, cause }),
  });

/**
 * Effect v4 service encapsulating all parish read queries against the active ParvisDb.
 * Works identically on Cloudflare D1 (self-hosted) and Turso/libSQL (hosted platform).
 */
export class ParishRepository extends Context.Service<ParishRepository, ParishRepositoryShape>()(
  "@parvis/core/db/queries/ParishRepository",
) {
  static layer: Layer.Layer<ParishRepository, never, ParvisDb> = Layer.effect(
    ParishRepository,
    Effect.gen(function* () {
      const { db } = yield* ParvisDb;

      const getProfile: ParishRepositoryShape["getProfile"] = runQuery("getParishProfile", () =>
        db.select().from(parishProfile).where(eq(parishProfile.id, "primary")).limit(1),
      ).pipe(Effect.map((rows) => Option.fromNullishOr(rows[0])));

      const listActiveScheduleRules: ParishRepositoryShape["listActiveScheduleRules"] = runQuery(
        "listActiveScheduleRules",
        () =>
          db
            .select()
            .from(scheduleRules)
            .where(eq(scheduleRules.isActive, true))
            .orderBy(asc(scheduleRules.dayOfWeek), asc(scheduleRules.startTime)),
      );

      const listScheduleOverrides: ParishRepositoryShape["listScheduleOverrides"] = runQuery(
        "listScheduleOverrides",
        () =>
          db
            .select()
            .from(scheduleOverrides)
            .orderBy(asc(scheduleOverrides.date), asc(scheduleOverrides.startTime)),
      );

      const listPublishedBulletins: ParishRepositoryShape["listPublishedBulletins"] = Effect.fn(
        "ParishRepository.listPublishedBulletins",
      )(function* (limit = 12) {
        return yield* runQuery("listPublishedBulletins", () =>
          db
            .select()
            .from(bulletins)
            .where(eq(bulletins.isPublished, true))
            .orderBy(desc(bulletins.publishedForDate))
            .limit(limit),
        );
      });

      const listParishAnnouncements: ParishRepositoryShape["listParishAnnouncements"] = runQuery(
        "listParishAnnouncements",
        () =>
          db
            .select()
            .from(announcements)
            .where(isNull(announcements.groupId))
            .orderBy(desc(announcements.isPinned), desc(announcements.createdAt)),
      );

      const listPublicGroups: ParishRepositoryShape["listPublicGroups"] = runQuery(
        "listPublicGroups",
        () => db.select().from(groups).where(eq(groups.isPublic, true)).orderBy(asc(groups.name)),
      );

      const getGroupBySlug: ParishRepositoryShape["getGroupBySlug"] = Effect.fn(
        "ParishRepository.getGroupBySlug",
      )(function* (slug: string) {
        const rows = yield* runQuery("getGroupBySlug", () =>
          db.select().from(groups).where(eq(groups.slug, slug)).limit(1),
        );
        const found = rows[0];
        if (found === undefined) {
          return yield* new GroupNotFoundError({ slug });
        }
        return found;
      });

      const listPublicClergyStaff: ParishRepositoryShape["listPublicClergyStaff"] = runQuery(
        "listPublicClergyStaff",
        () =>
          db
            .select()
            .from(clergyStaff)
            .where(eq(clergyStaff.isPublic, true))
            .orderBy(asc(clergyStaff.sortOrder), asc(clergyStaff.name)),
      );

      const listPublishedParishPages: ParishRepositoryShape["listPublishedParishPages"] = runQuery(
        "listPublishedParishPages",
        () =>
          db
            .select()
            .from(pages)
            .where(isNull(pages.groupId))
            .orderBy(asc(pages.sortOrder), asc(pages.title)),
      );

      const getSnapshot: ParishRepositoryShape["getSnapshot"] = Effect.gen(function* () {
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
            listActiveScheduleRules,
            listScheduleOverrides,
            listPublishedBulletins(),
            listParishAnnouncements,
            listPublicGroups,
            listPublicClergyStaff,
            listPublishedParishPages,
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
        };
      });

      return {
        getProfile,
        listActiveScheduleRules,
        listScheduleOverrides,
        listPublishedBulletins,
        listParishAnnouncements,
        listPublicGroups,
        getGroupBySlug,
        listPublicClergyStaff,
        listPublishedParishPages,
        getSnapshot,
      };
    }),
  );
}
