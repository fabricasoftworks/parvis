import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { users } from "../auth/auth.sql.ts";
import { id, prefixedID, timestamps } from "../drizzle/types.ts";

export const groupCategoryValues = [
  "liturgy",
  "faith_formation",
  "outreach",
  "fellowship",
  "youth",
  "council",
  "other",
] as const;
export type GroupCategory = (typeof groupCategoryValues)[number];

export const groups = sqliteTable(
  "groups",
  {
    ...id("group"),
    ...timestamps,
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    category: text("category", { enum: groupCategoryValues }).notNull().default("fellowship"),
    summary: text("summary"),
    descriptionMarkdown: text("description_markdown"),
    meetingSchedule: text("meeting_schedule"),
    contactName: text("contact_name"),
    contactEmail: text("contact_email"),
    isPublic: integer("is_public", { mode: "boolean" }).notNull().default(true),
    subsiteEnabled: integer("subsite_enabled", { mode: "boolean" }).notNull().default(false),
  },
  (table) => [
    uniqueIndex("groups_slug_active_uidx")
      .on(table.slug)
      .where(sql`${table.deletedAt} is null`),
    check(
      "groups_category_chk",
      sql`${table.category} in ('liturgy', 'faith_formation', 'outreach', 'fellowship', 'youth', 'council', 'other')`,
    ),
  ],
);

export const groupMemberships = sqliteTable(
  "group_memberships",
  {
    ...id("groupMembership"),
    ...timestamps,
    groupId: prefixedID("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: prefixedID("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["leader", "editor"] })
      .notNull()
      .default("editor"),
  },
  (table) => [
    uniqueIndex("group_memberships_active_uidx")
      .on(table.groupId, table.userId)
      .where(sql`${table.deletedAt} is null`),
    check("group_memberships_role_chk", sql`${table.role} in ('leader', 'editor')`),
  ],
);

export type Group = typeof groups.$inferSelect;
export type GroupMembership = typeof groupMemberships.$inferSelect;
