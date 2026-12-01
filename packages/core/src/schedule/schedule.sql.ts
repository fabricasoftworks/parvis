import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { id, prefixedID, timestamps } from "../drizzle/types.ts";
import { churches } from "../parish/parish.sql.ts";

export const scheduleTypeValues = ["mass", "confession", "adoration", "devotion"] as const;
export type ScheduleType = (typeof scheduleTypeValues)[number];

export const scheduleOverrideActionValues = ["add", "cancel", "modify"] as const;
export type ScheduleOverrideAction = (typeof scheduleOverrideActionValues)[number];

export const scheduleRules = sqliteTable(
  "schedule_rules",
  {
    ...id("scheduleRule"),
    ...timestamps,
    /** Optional FK to a specific church/campus in multi-church pastorates */
    churchId: prefixedID("church_id").references(() => churches.id, {
      onDelete: "set null",
    }),
    type: text("type", { enum: scheduleTypeValues }).notNull(),
    title: text("title").notNull(),
    /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
    dayOfWeek: integer("day_of_week").notNull(),
    /** 24-hour local parish time "HH:MM" */
    startTime: text("start_time").notNull(),
    endTime: text("end_time"),
    language: text("language").notNull().default("English"),
    location: text("location").notNull().default("Main Church"),
    notes: text("notes"),
    isVigil: integer("is_vigil", { mode: "boolean" }).notNull().default(false),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  },
  (table) => [
    index("schedule_rules_day_type_idx").on(table.dayOfWeek, table.type),
    index("schedule_rules_church_idx").on(table.churchId),
    check("schedule_rules_dow_chk", sql`${table.dayOfWeek} between 0 and 6`),
    check(
      "schedule_rules_type_chk",
      sql`${table.type} in ('mass', 'confession', 'adoration', 'devotion')`,
    ),
  ],
);

export const scheduleOverrides = sqliteTable(
  "schedule_overrides",
  {
    ...id("scheduleOverride"),
    ...timestamps,
    churchId: prefixedID("church_id").references(() => churches.id, {
      onDelete: "set null",
    }),
    /** ISO calendar date in parish timezone: "YYYY-MM-DD" */
    date: text("date").notNull(),
    type: text("type", { enum: scheduleTypeValues }).notNull(),
    action: text("action", { enum: scheduleOverrideActionValues }).notNull(),
    replacesRuleId: prefixedID("replaces_rule_id").references(() => scheduleRules.id, {
      onDelete: "set null",
    }),
    title: text("title"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    language: text("language"),
    location: text("location"),
    reason: text("reason").notNull(),
  },
  (table) => [
    index("schedule_overrides_date_idx").on(table.date),
    index("schedule_overrides_church_idx").on(table.churchId),
    check("schedule_overrides_action_chk", sql`${table.action} in ('add', 'cancel', 'modify')`),
    check(
      "schedule_overrides_type_chk",
      sql`${table.type} in ('mass', 'confession', 'adoration', 'devotion')`,
    ),
  ],
);

export type ScheduleRule = typeof scheduleRules.$inferSelect;
export type ScheduleOverride = typeof scheduleOverrides.$inferSelect;
