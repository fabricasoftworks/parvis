import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { id, prefixedID, timestampColumn, timestamps } from "../drizzle/types.ts";
import { groups } from "../group/group.sql.ts";

export const announcementLevelValues = ["info", "important", "urgent"] as const;
export type AnnouncementLevel = (typeof announcementLevelValues)[number];

export const pageStatusValues = ["draft", "published"] as const;
export type PageStatus = (typeof pageStatusValues)[number];

export const announcements = sqliteTable(
  "announcements",
  {
    ...id("announcement"),
    ...timestamps,
    /** Null = parish-wide; set = scoped to a ministry/group */
    groupId: prefixedID("group_id").references(() => groups.id, {
      onDelete: "cascade",
    }),
    level: text("level", { enum: announcementLevelValues }).notNull().default("info"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    ctaLabel: text("cta_label"),
    ctaUrl: text("cta_url"),
    isPinned: integer("is_pinned", { mode: "boolean" }).notNull().default(false),
    startsAt: timestampColumn("starts_at"),
    endsAt: timestampColumn("ends_at"),
  },
  (table) => [
    index("announcements_group_idx").on(table.groupId),
    index("announcements_level_idx").on(table.level),
    check("announcements_level_chk", sql`${table.level} in ('info', 'important', 'urgent')`),
  ],
);

export const pages = sqliteTable(
  "pages",
  {
    ...id("page"),
    ...timestamps,
    /** Null = parish-wide page; set = belongs to a ministry sub-site */
    groupId: prefixedID("group_id").references(() => groups.id, {
      onDelete: "cascade",
    }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    excerpt: text("excerpt"),
    contentMarkdown: text("content_markdown").notNull().default(""),
    status: text("status", { enum: pageStatusValues }).notNull().default("draft"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("pages_group_slug_active_uidx")
      .on(table.groupId, table.slug)
      .where(sql`${table.deletedAt} is null`),
    check("pages_status_chk", sql`${table.status} in ('draft', 'published')`),
  ],
);

export type Announcement = typeof announcements.$inferSelect;
export type Page = typeof pages.$inferSelect;
