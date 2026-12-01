import { and, asc, desc, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import { ParvisDb, runDb } from "../drizzle/client.ts";
import { announcements, pages } from "./content.sql.ts";

export * from "./content.sql.ts";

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
