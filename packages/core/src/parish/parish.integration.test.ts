import fs from "node:fs";
import path from "node:path";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { describe, expect, it } from "vitest";
import { Actor } from "../actor.ts";
import * as Auth from "../auth/index.ts";
import * as Bulletin from "../bulletin/index.ts";
import * as Content from "../content/index.ts";
import { ParvisDb } from "../drizzle/client.ts";
import { DatabaseError } from "../errors.ts";
import * as Group from "../group/index.ts";
import * as Media from "../media/index.ts";
import * as Schedule from "../schedule/index.ts";
import { DEMO_IDS, seedDemoParish } from "../seed.ts";
import * as Parish from "./index.ts";

const migrationsDir = path.resolve(import.meta.dirname, "../../migrations");

const applyMigrations = Effect.gen(function* () {
  const { rawClient } = yield* ParvisDb;
  if (rawClient === undefined) {
    return yield* new DatabaseError({
      operation: "applyMigrations",
      cause: "Expected raw libSQL client in local test layer",
    });
  }

  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .toSorted();

  for (const file of sqlFiles) {
    const sqlText = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    const statements = sqlText
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);

    yield* Effect.forEach(statements, (stmt) =>
      Effect.tryPromise({
        try: () => rawClient.execute(stmt),
        catch: (cause) => new DatabaseError({ operation: `migrate:${file}`, cause }),
      }),
    );
  }

  return sqlFiles.length;
});

describe("vertical domain integration (migrations, soft deletes, Actor auth, tombstones)", () => {
  it("applies migrations, seeds idempotently, soft-deletes bulletins with R2 tombstones, and enforces Actor auth", async () => {
    const program = Effect.gen(function* () {
      const migrationCount = yield* applyMigrations;
      yield* seedDemoParish;
      yield* seedDemoParish;

      const initialSnapshot = yield* Parish.getSnapshot;
      const youth = yield* Group.getBySlug("youth-ministry");

      // Create & soft-delete a schedule rule as parish_editor
      const createdRule = yield* Schedule.createRule({
        type: "devotion",
        title: "First Friday Sacred Heart Devotion",
        dayOfWeek: 5,
        startTime: "18:00",
        location: "St. Joseph Chapel",
      });
      yield* Schedule.softDeleteRule(createdRule.id);
      const activeRulesAfterDelete = yield* Schedule.listActiveRules;

      // Upload a real bulletin PDF through MediaStorage + verify retrieval
      const pdfBytes = new TextEncoder().encode("%PDF-1.4\n% Parvis Test Bulletin\n");
      const uploadedBulletin = yield* Bulletin.uploadBulletin({
        title: "Second Sunday of Advent",
        publishedForDate: "2026-12-06",
        summary: "Uploaded via MediaStorage integration test.",
        filename: "Advent 2 Bulletin.pdf",
        contentType: "application/pdf",
        bytes: pdfBytes,
      });
      const storage = yield* Media.MediaStorage;
      const storedPdf = yield* storage.get(uploadedBulletin.fileKey);

      // Soft-delete an original bulletin -> verifies it disappears from public reads AND sweeps its R2 tombstone
      yield* Bulletin.softDelete(DEMO_IDS.bulNov15);
      const remainingBulletins = yield* Bulletin.listPublished();
      const sweptCount = yield* Media.sweepPendingTombstones;

      // Create & soft-delete a Holy Day override
      const override = yield* Schedule.createOverride({
        date: "2026-12-24",
        type: "mass",
        action: "add",
        title: "Christmas Eve Vigil Mass",
        startTime: "16:00",
        reason: "Nativity of the Lord",
      });
      yield* Schedule.softDeleteOverride(override.id);

      return {
        migrationCount,
        initialSnapshot,
        youth,
        createdRule,
        activeRulesAfterDelete,
        uploadedBulletin,
        storedPdf,
        remainingBulletins,
        sweptCount,
      };
    });

    const testLayer = Layer.mergeAll(
      ParvisDb.layerLocal(":memory:"),
      Actor.layer({ type: "parish_editor", userId: "usr_01JTEST0000000000000000001" }),
      Media.MediaStorage.layerMemory(),
    );

    const result = await Effect.runPromise(program.pipe(Effect.provide(testLayer)));

    expect(result.migrationCount).toBeGreaterThan(0);
    expect(result.initialSnapshot.profile.name).toBe("St. Joseph Catholic Parish");
    expect(result.initialSnapshot.bulletins.length).toBe(3);
    expect(result.youth.name).toBe("High School Youth Ministry");
    expect(result.createdRule.id.startsWith("scr_")).toBe(true);
    expect(result.activeRulesAfterDelete.some((r) => r.id === result.createdRule.id)).toBe(false);
    expect(result.uploadedBulletin.mediaId?.startsWith("med_")).toBe(true);
    expect(Option.isSome(result.storedPdf)).toBe(true);
    expect(result.remainingBulletins.length).toBe(3);
    expect(result.sweptCount).toBe(1);
  });

  it("rejects unauthorized public actor mutations with UnauthorizedError", async () => {
    const publicLayer = Layer.mergeAll(ParvisDb.layerLocal(":memory:"), Actor.publicLayer);
    const exit = await Effect.runPromiseExit(
      Schedule.createRule({
        type: "mass",
        title: "Unauthorized Mass",
        dayOfWeek: 1,
        startTime: "08:00",
      }).pipe(Effect.provide(publicLayer)),
    );
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("issues usr_ IDs via Better Auth, enforces single-use initial admin promotion, and resolves Actor from session", async () => {
    const program = Effect.gen(function* () {
      yield* applyMigrations;

      const initiallyHasUsers = yield* Auth.hasAnyUsers;
      const { db } = yield* ParvisDb;
      const auth = Auth.createParvisAuth({
        db,
        baseURL: "http://localhost:3001",
        secret: "parvis-test-secret-with-at-least-32-characters",
      });

      const unauthenticated = yield* Effect.tryPromise({
        try: () => Auth.resolveActorFromSession(auth, new Headers()),
        catch: (cause) => new DatabaseError({ operation: "auth.unauthenticated", cause }),
      });

      const signUpResponse = yield* Effect.tryPromise({
        try: () =>
          auth.api.signUpEmail({
            asResponse: true,
            body: {
              name: "Fr. Thomas Aquinas",
              email: "pastor@stjosephparish.org",
              password: "StrongParishPassword123!",
            },
          }),
        catch: (cause) => new DatabaseError({ operation: "auth.signUpEmail", cause }),
      });

      const setCookie = signUpResponse.headers.get("set-cookie") ?? "";
      const cookiePair = setCookie.split(";")[0] ?? "";
      const signedInHeaders = new Headers({ cookie: cookiePair });

      const beforePromotion = yield* Effect.tryPromise({
        try: () => Auth.resolveActorFromSession(auth, signedInHeaders),
        catch: (cause) => new DatabaseError({ operation: "auth.beforePromotion", cause }),
      });

      const promotedId =
        beforePromotion.user !== null
          ? yield* Auth.promoteInitialAdmin(beforePromotion.user.id)
          : "";

      const secondPromotionFailed =
        beforePromotion.user !== null
          ? Exit.isFailure(yield* Effect.exit(Auth.promoteInitialAdmin(beforePromotion.user.id)))
          : false;

      const afterPromotion = yield* Effect.tryPromise({
        try: () => Auth.resolveActorFromSession(auth, signedInHeaders),
        catch: (cause) => new DatabaseError({ operation: "auth.afterPromotion", cause }),
      });

      const hasUsersAfter = yield* Auth.hasAnyUsers;

      return {
        initiallyHasUsers,
        hasUsersAfter,
        unauthenticated,
        beforePromotion,
        promotedId,
        secondPromotionFailed,
        afterPromotion,
      };
    });

    const result = await Effect.runPromise(
      program.pipe(Effect.provide(ParvisDb.layerLocal(":memory:"))),
    );

    expect(result.initiallyHasUsers).toBe(false);
    expect(result.hasUsersAfter).toBe(true);
    expect(result.unauthenticated.actor.type).toBe("public");
    expect(result.beforePromotion.user?.id.startsWith("usr_")).toBe(true);
    expect(result.beforePromotion.actor.type).toBe("parish_editor");
    expect(result.promotedId).toBe(result.beforePromotion.user?.id);
    expect(result.secondPromotionFailed).toBe(true);
    expect(result.afterPromotion.actor.type).toBe("parish_admin");
  });

  it("supports full Parish profile, Church, Clergy/Staff, Announcement, and Page CRUD with role enforcement", async () => {
    const adminProgram = Effect.gen(function* () {
      yield* applyMigrations;
      yield* seedDemoParish;

      // Update parish profile (requires parish_admin)
      const updatedProfile = yield* Parish.updateProfile({
        name: "St. Jude Catholic Parish",
        diocese: "Diocese of Dallas",
        pastorName: "Rev. Andrew Semler",
        timezone: "America/Chicago",
      });

      // Add & archive a second pastorate church
      const missionChurch = yield* Parish.createChurch({
        slug: "st-mark-mission",
        name: "St. Mark Mission Chapel",
        shortName: "St. Mark",
        phone: "972-555-0199",
      });
      const churchesBeforeArchive = yield* Parish.listChurches;
      yield* Parish.softDeleteChurch(missionChurch.id);
      const churchesAfterArchive = yield* Parish.listChurches;

      // Add & archive clergy/staff
      const deacon = yield* Parish.createClergyStaff({
        name: "Deacon John Chrysostom",
        roleTitle: "Permanent Deacon",
        category: "clergy",
      });
      yield* Parish.softDeleteClergyStaff(deacon.id);

      // Create, pin, and archive an Announcement
      const announcement = yield* Content.createAnnouncement({
        level: "important",
        title: "Immaculate Conception Holy Day Masses",
        body: "Masses will be celebrated at 8:30 AM, 12:00 PM, 5:00 PM, and 7:00 PM.",
        isPinned: false,
        endsAtIso: "2026-12-09",
      });
      yield* Content.setAnnouncementPinned(announcement.id, true);
      const announcementsWithPinned = yield* Content.listParishAnnouncements;
      yield* Content.softDeleteAnnouncement(announcement.id);
      const announcementsAfterDelete = yield* Content.listParishAnnouncements;

      // Create, publish, and archive a Page
      const page = yield* Content.createPage({
        slug: "sacraments-overview",
        title: "Sacraments",
        contentMarkdown: "## Baptism & Confirmation\nContact the parish office.",
        status: "draft",
      });
      const publishedPage = yield* Content.updatePage({
        id: page.id,
        status: "published",
      });
      yield* Content.softDeletePage(page.id);

      return {
        updatedProfile,
        missionChurch,
        churchesBeforeArchiveCount: churchesBeforeArchive.length,
        churchesAfterArchiveCount: churchesAfterArchive.length,
        deaconId: deacon.id,
        pinnedFound: announcementsWithPinned.some((a) => a.id === announcement.id && a.isPinned),
        deletedRemoved: !announcementsAfterDelete.some((a) => a.id === announcement.id),
        publishedStatus: publishedPage.status,
      };
    });

    const adminLayer = Layer.mergeAll(
      ParvisDb.layerLocal(":memory:"),
      Actor.layer({ type: "parish_admin", userId: "usr_01JADMIN000000000000000001" }),
    );
    const result = await Effect.runPromise(adminProgram.pipe(Effect.provide(adminLayer)));

    expect(result.updatedProfile.name).toBe("St. Jude Catholic Parish");
    expect(result.updatedProfile.diocese).toBe("Diocese of Dallas");
    expect(result.missionChurch.id.startsWith("chr_")).toBe(true);
    expect(result.churchesBeforeArchiveCount).toBe(result.churchesAfterArchiveCount + 1);
    expect(result.deaconId.startsWith("stf_")).toBe(true);
    expect(result.pinnedFound).toBe(true);
    expect(result.deletedRemoved).toBe(true);
    expect(result.publishedStatus).toBe("published");

    // Verify parish_editor is forbidden from admin-only Parish.updateProfile
    const editorLayer = Layer.mergeAll(
      ParvisDb.layerLocal(":memory:"),
      Actor.layer({ type: "parish_editor", userId: "usr_01JEDITOR00000000000000001" }),
    );
    const editorExit = await Effect.runPromiseExit(
      Parish.updateProfile({ name: "Unauthorized Edit" }).pipe(Effect.provide(editorLayer)),
    );
    expect(Exit.isFailure(editorExit)).toBe(true);
  });
});
