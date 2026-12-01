import { and, asc, desc, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { requireGroupAccess, requireParishEditor } from "../actor.ts";
import { ParvisDb, runDb, runDbExec } from "../drizzle/client.ts";
import { createID, IDSchema } from "../drizzle/id.ts";
import { EntityNotFoundError } from "../errors.ts";
import { announcementLevelValues, announcements, pageStatusValues, pages } from "./content.sql.ts";
import type { Announcement, Page } from "./content.sql.ts";

export * from "./content.sql.ts";

const IsoDateTimeOrDateSchema = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?$/),
);

export const CreateAnnouncementInput = Schema.Struct({
  groupId: Schema.optional(Schema.NullOr(IDSchema("group"))),
  level: Schema.optional(Schema.Literals(announcementLevelValues)),
  title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
  body: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(4000)),
  ctaLabel: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(80)))),
  ctaUrl: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(300)))),
  isPinned: Schema.optional(Schema.Boolean),
  startsAtIso: Schema.optional(Schema.NullOr(IsoDateTimeOrDateSchema)),
  endsAtIso: Schema.optional(Schema.NullOr(IsoDateTimeOrDateSchema)),
});
export type CreateAnnouncementInput = typeof CreateAnnouncementInput.Type;

export const CreatePageInput = Schema.Struct({
  groupId: Schema.optional(Schema.NullOr(IDSchema("group"))),
  slug: Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)),
  title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
  excerpt: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(400)))),
  contentMarkdown: Schema.optional(Schema.String),
  status: Schema.optional(Schema.Literals(pageStatusValues)),
  sortOrder: Schema.optional(Schema.Int),
});
export type CreatePageInput = typeof CreatePageInput.Type;

export const UpdatePageInput = Schema.Struct({
  id: IDSchema("page"),
  title: Schema.optional(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200))),
  excerpt: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(400)))),
  contentMarkdown: Schema.optional(Schema.String),
  status: Schema.optional(Schema.Literals(pageStatusValues)),
  sortOrder: Schema.optional(Schema.Int),
});
export type UpdatePageInput = typeof UpdatePageInput.Type;

function parseOptionalTimestamp(iso: string | null | undefined): Date | null {
  if (iso === null || iso === undefined || iso === "") {
    return null;
  }
  const normalized = iso.length === 10 ? `${iso}T00:00:00.000Z` : iso;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const listParishAnnouncements = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  return yield* runDb("content.listParishAnnouncements", () =>
    db
      .select()
      .from(announcements)
      .where(and(isNull(announcements.groupId), isNull(announcements.deletedAt)))
      .orderBy(desc(announcements.isPinned), desc(announcements.createdAt)),
  );
});

export const createAnnouncement = Effect.fn("content.createAnnouncement")(function* (
  input: CreateAnnouncementInput,
) {
  const groupId = input.groupId ?? null;
  if (groupId !== null) {
    yield* requireGroupAccess(groupId, "content.createAnnouncement");
  } else {
    yield* requireParishEditor("content.createAnnouncement");
  }

  const { db } = yield* ParvisDb;
  const now = new Date();
  const row: Announcement = {
    id: createID("announcement"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    groupId,
    level: input.level ?? "info",
    title: input.title,
    body: input.body,
    ctaLabel: input.ctaLabel ?? null,
    ctaUrl: input.ctaUrl ?? null,
    isPinned: input.isPinned ?? false,
    startsAt: parseOptionalTimestamp(input.startsAtIso),
    endsAt: parseOptionalTimestamp(input.endsAtIso),
  };

  yield* runDbExec("content.createAnnouncement", () => db.insert(announcements).values(row));
  return row;
});

export const setAnnouncementPinned = Effect.fn("content.setAnnouncementPinned")(function* (
  announcementId: string,
  isPinned: boolean,
) {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("content.findAnnouncement", () =>
    db
      .select()
      .from(announcements)
      .where(and(eq(announcements.id, announcementId), isNull(announcements.deletedAt)))
      .limit(1),
  );
  const existing = rows[0];
  if (existing === undefined) {
    return yield* new EntityNotFoundError({ entity: "announcement", id: announcementId });
  }
  if (existing.groupId !== null) {
    yield* requireGroupAccess(existing.groupId, "content.setAnnouncementPinned");
  } else {
    yield* requireParishEditor("content.setAnnouncementPinned");
  }

  yield* runDbExec("content.setAnnouncementPinned", () =>
    db
      .update(announcements)
      .set({ isPinned, updatedAt: new Date() })
      .where(eq(announcements.id, announcementId)),
  );
  return announcementId;
});

export const softDeleteAnnouncement = Effect.fn("content.softDeleteAnnouncement")(function* (
  announcementId: string,
) {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("content.findAnnouncement", () =>
    db
      .select()
      .from(announcements)
      .where(and(eq(announcements.id, announcementId), isNull(announcements.deletedAt)))
      .limit(1),
  );
  const existing = rows[0];
  if (existing === undefined) {
    return yield* new EntityNotFoundError({ entity: "announcement", id: announcementId });
  }
  if (existing.groupId !== null) {
    yield* requireGroupAccess(existing.groupId, "content.softDeleteAnnouncement");
  } else {
    yield* requireParishEditor("content.softDeleteAnnouncement");
  }

  const now = new Date();
  yield* runDbExec("content.softDeleteAnnouncement", () =>
    db
      .update(announcements)
      .set({ deletedAt: now, updatedAt: now, isPinned: false })
      .where(eq(announcements.id, announcementId)),
  );
  return announcementId;
});

export const listPublishedParishPages = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  return yield* runDb("content.listPublishedParishPages", () =>
    db
      .select()
      .from(pages)
      .where(and(isNull(pages.groupId), eq(pages.status, "published"), isNull(pages.deletedAt)))
      .orderBy(asc(pages.sortOrder), asc(pages.title)),
  );
});

export const listAllParishPages = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  return yield* runDb("content.listAllParishPages", () =>
    db
      .select()
      .from(pages)
      .where(and(isNull(pages.groupId), isNull(pages.deletedAt)))
      .orderBy(asc(pages.sortOrder), asc(pages.title)),
  );
});

export const createPage = Effect.fn("content.createPage")(function* (input: CreatePageInput) {
  const groupId = input.groupId ?? null;
  if (groupId !== null) {
    yield* requireGroupAccess(groupId, "content.createPage");
  } else {
    yield* requireParishEditor("content.createPage");
  }

  const { db } = yield* ParvisDb;
  const now = new Date();
  const row: Page = {
    id: createID("page"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    groupId,
    slug: input.slug,
    title: input.title,
    excerpt: input.excerpt ?? null,
    contentMarkdown: input.contentMarkdown ?? "",
    status: input.status ?? "draft",
    sortOrder: input.sortOrder ?? 0,
  };
  yield* runDbExec("content.createPage", () => db.insert(pages).values(row));
  return row;
});

export const updatePage = Effect.fn("content.updatePage")(function* (input: UpdatePageInput) {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("content.findPage", () =>
    db
      .select()
      .from(pages)
      .where(and(eq(pages.id, input.id), isNull(pages.deletedAt)))
      .limit(1),
  );
  const existing = rows[0];
  if (existing === undefined) {
    return yield* new EntityNotFoundError({ entity: "page", id: input.id });
  }
  if (existing.groupId !== null) {
    yield* requireGroupAccess(existing.groupId, "content.updatePage");
  } else {
    yield* requireParishEditor("content.updatePage");
  }

  const now = new Date();
  const updated: Page = {
    ...existing,
    title: input.title ?? existing.title,
    excerpt: input.excerpt !== undefined ? input.excerpt : existing.excerpt,
    contentMarkdown: input.contentMarkdown ?? existing.contentMarkdown,
    status: input.status ?? existing.status,
    sortOrder: input.sortOrder ?? existing.sortOrder,
    updatedAt: now,
  };

  yield* runDbExec("content.updatePage", () =>
    db
      .update(pages)
      .set({
        title: updated.title,
        excerpt: updated.excerpt,
        contentMarkdown: updated.contentMarkdown,
        status: updated.status,
        sortOrder: updated.sortOrder,
        updatedAt: now,
      })
      .where(eq(pages.id, input.id)),
  );
  return updated;
});

export const softDeletePage = Effect.fn("content.softDeletePage")(function* (pageId: string) {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("content.findPage", () =>
    db
      .select()
      .from(pages)
      .where(and(eq(pages.id, pageId), isNull(pages.deletedAt)))
      .limit(1),
  );
  const existing = rows[0];
  if (existing === undefined) {
    return yield* new EntityNotFoundError({ entity: "page", id: pageId });
  }
  if (existing.groupId !== null) {
    yield* requireGroupAccess(existing.groupId, "content.softDeletePage");
  } else {
    yield* requireParishEditor("content.softDeletePage");
  }

  const now = new Date();
  yield* runDbExec("content.softDeletePage", () =>
    db
      .update(pages)
      .set({ deletedAt: now, updatedAt: now, status: "draft" })
      .where(eq(pages.id, pageId)),
  );
  return pageId;
});
