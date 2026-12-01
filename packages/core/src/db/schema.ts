import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// =============================================================================
// Better Auth Core Tables (SQLite — compatible with D1, Turso/libSQL, & local)
// =============================================================================

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  role: text("role", {
    enum: ["parish_admin", "parish_editor", "group_leader"],
  })
    .notNull()
    .default("parish_editor"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", {
      mode: "timestamp",
    }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", {
      mode: "timestamp",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)],
);

export const verifications = sqliteTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }),
    updatedAt: integer("updated_at", { mode: "timestamp" }),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

// =============================================================================
// Parish Identity (1-row profile per isolated parish database)
// =============================================================================

export const parishProfile = sqliteTable("parish_profile", {
  id: text("id").primaryKey().default("primary"),
  name: text("name").notNull(),
  tagline: text("tagline"),
  diocese: text("diocese"),
  pastorName: text("pastor_name"),
  addressLine1: text("address_line_1"),
  addressLine2: text("address_line_2"),
  city: text("city"),
  stateProvince: text("state_province"),
  postalCode: text("postal_code"),
  country: text("country").default("US"),
  phone: text("phone"),
  email: text("email"),
  officeHours: text("office_hours"),
  timezone: text("timezone").notNull().default("America/Chicago"),
  givingUrl: text("giving_url"),
  livestreamUrl: text("livestream_url"),
  themeKey: text("theme_key").notNull().default("classic-stone"),
  liturgicalThemeAuto: integer("liturgical_theme_auto", { mode: "boolean" })
    .notNull()
    .default(true),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

// =============================================================================
// Ministries & Parish Groups (Sub-site ready from day 1)
// =============================================================================

export const groups = sqliteTable(
  "groups",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    category: text("category", {
      enum: ["liturgy", "faith_formation", "outreach", "fellowship", "youth", "council", "other"],
    })
      .notNull()
      .default("fellowship"),
    summary: text("summary"),
    descriptionMarkdown: text("description_markdown"),
    meetingSchedule: text("meeting_schedule"),
    contactName: text("contact_name"),
    contactEmail: text("contact_email"),
    isPublic: integer("is_public", { mode: "boolean" }).notNull().default(true),
    subsiteEnabled: integer("subsite_enabled", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [uniqueIndex("groups_slug_uidx").on(table.slug)],
);

export const groupMemberships = sqliteTable(
  "group_memberships",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["leader", "editor"] })
      .notNull()
      .default("editor"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [uniqueIndex("group_memberships_group_user_uidx").on(table.groupId, table.userId)],
);

// =============================================================================
// Sacramental & Liturgical Schedules (Recurring rules + Date overrides)
// =============================================================================

export const scheduleTypeValues = ["mass", "confession", "adoration", "devotion"] as const;
export type ScheduleType = (typeof scheduleTypeValues)[number];

export const scheduleRules = sqliteTable(
  "schedule_rules",
  {
    id: text("id").primaryKey(),
    type: text("type", { enum: scheduleTypeValues }).notNull(),
    title: text("title").notNull(),
    /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
    dayOfWeek: integer("day_of_week").notNull(),
    /** 24-hour local parish time "HH:MM", e.g. "08:30", "17:00" */
    startTime: text("start_time").notNull(),
    /** Optional 24-hour end time "HH:MM" (especially for Confession / Adoration) */
    endTime: text("end_time"),
    language: text("language").notNull().default("English"),
    location: text("location").notNull().default("Main Church"),
    notes: text("notes"),
    isVigil: integer("is_vigil", { mode: "boolean" }).notNull().default(false),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [index("schedule_rules_day_type_idx").on(table.dayOfWeek, table.type)],
);

export const scheduleOverrides = sqliteTable(
  "schedule_overrides",
  {
    id: text("id").primaryKey(),
    /** ISO calendar date in parish timezone: "YYYY-MM-DD" */
    date: text("date").notNull(),
    type: text("type", { enum: scheduleTypeValues }).notNull(),
    action: text("action", { enum: ["add", "cancel", "modify"] }).notNull(),
    /** Required for "cancel" and "modify" overrides */
    replacesRuleId: text("replaces_rule_id").references(() => scheduleRules.id, {
      onDelete: "set null",
    }),
    title: text("title"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    language: text("language"),
    location: text("location"),
    /** e.g. "Solemnity of the Immaculate Conception" or "Winter Weather Cancellation" */
    reason: text("reason").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [index("schedule_overrides_date_idx").on(table.date)],
);

// =============================================================================
// Weekly Bulletins (Stored in R2, indexed in SQLite)
// =============================================================================

export const bulletins = sqliteTable(
  "bulletins",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    /** Sunday date the bulletin is for: "YYYY-MM-DD" */
    publishedForDate: text("published_for_date").notNull(),
    /** Object key inside the parish's R2 bucket/prefix */
    fileKey: text("file_key").notNull(),
    fileUrl: text("file_url").notNull(),
    fileSizeBytes: integer("file_size_bytes"),
    summary: text("summary"),
    isPublished: integer("is_published", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [index("bulletins_date_idx").on(table.publishedForDate)],
);

// =============================================================================
// Announcements & Urgent Alerts (e.g., Snow Day Mass Cancellations)
// =============================================================================

export const announcements = sqliteTable(
  "announcements",
  {
    id: text("id").primaryKey(),
    /** Null = parish-wide; set = scoped to a ministry/group */
    groupId: text("group_id").references(() => groups.id, {
      onDelete: "cascade",
    }),
    level: text("level", { enum: ["info", "important", "urgent"] })
      .notNull()
      .default("info"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    ctaLabel: text("cta_label"),
    ctaUrl: text("cta_url"),
    isPinned: integer("is_pinned", { mode: "boolean" }).notNull().default(false),
    startsAt: integer("starts_at", { mode: "timestamp" }),
    endsAt: integer("ends_at", { mode: "timestamp" }),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [
    index("announcements_group_idx").on(table.groupId),
    index("announcements_level_idx").on(table.level),
  ],
);

// =============================================================================
// Pages (Parish & Ministry Sub-site Pages)
// =============================================================================

export const pages = sqliteTable(
  "pages",
  {
    id: text("id").primaryKey(),
    /** Null = parish-wide page; set = belongs to a ministry sub-site */
    groupId: text("group_id").references(() => groups.id, {
      onDelete: "cascade",
    }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    excerpt: text("excerpt"),
    contentMarkdown: text("content_markdown").notNull().default(""),
    status: text("status", { enum: ["draft", "published"] })
      .notNull()
      .default("draft"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [uniqueIndex("pages_group_slug_uidx").on(table.groupId, table.slug)],
);

// =============================================================================
// Clergy & Staff Directory
// =============================================================================

export const clergyStaff = sqliteTable("clergy_staff", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  roleTitle: text("role_title").notNull(),
  category: text("category", { enum: ["clergy", "staff"] })
    .notNull()
    .default("staff"),
  bio: text("bio"),
  email: text("email"),
  phone: text("phone"),
  photoUrl: text("photo_url"),
  sortOrder: integer("sort_order").notNull().default(0),
  isPublic: integer("is_public", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

// =============================================================================
// Exported Schema Bundle & Row Types
// =============================================================================

export const schema = {
  users,
  sessions,
  accounts,
  verifications,
  parishProfile,
  groups,
  groupMemberships,
  scheduleRules,
  scheduleOverrides,
  bulletins,
  announcements,
  pages,
  clergyStaff,
};

export type ParishProfile = typeof parishProfile.$inferSelect;
export type Group = typeof groups.$inferSelect;
export type ScheduleRule = typeof scheduleRules.$inferSelect;
export type ScheduleOverride = typeof scheduleOverrides.$inferSelect;
export type Bulletin = typeof bulletins.$inferSelect;
export type Announcement = typeof announcements.$inferSelect;
export type Page = typeof pages.$inferSelect;
export type ClergyStaffMember = typeof clergyStaff.$inferSelect;
