import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import * as Schema from "effect/Schema";
import { id, timestampColumn, timestamps } from "../drizzle/types.ts";

export const ParishAddressSchema = Schema.Struct({
  line1: Schema.String,
  line2: Schema.optional(Schema.String),
  city: Schema.String,
  stateProvince: Schema.String,
  postalCode: Schema.String,
  country: Schema.optional(Schema.String),
});
export type ParishAddress = typeof ParishAddressSchema.Type;

export const ParishLinksSchema = Schema.Struct({
  givingUrl: Schema.optional(Schema.String),
  livestreamUrl: Schema.optional(Schema.String),
  dioceseUrl: Schema.optional(Schema.String),
  facebookUrl: Schema.optional(Schema.String),
  youtubeUrl: Schema.optional(Schema.String),
});
export type ParishLinks = typeof ParishLinksSchema.Type;

export const parishProfile = sqliteTable("parish_profile", {
  id: text("id").primaryKey().default("primary"),
  name: text("name").notNull(),
  tagline: text("tagline"),
  diocese: text("diocese"),
  pastorName: text("pastor_name"),
  address: text("address", { mode: "json" }).$type<ParishAddress>(),
  phone: text("phone"),
  email: text("email"),
  officeHours: text("office_hours"),
  timezone: text("timezone").notNull().default("America/Chicago"),
  links: text("links", { mode: "json" }).$type<ParishLinks>(),
  themeKey: text("theme_key").notNull().default("classic-stone"),
  liturgicalThemeAuto: integer("liturgical_theme_auto", { mode: "boolean" })
    .notNull()
    .default(true),
  updatedAt: timestampColumn("updated_at")
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date()),
});

export const clergyStaff = sqliteTable(
  "clergy_staff",
  {
    ...id("clergyStaff"),
    ...timestamps,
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
  },
  (table) => [check("clergy_staff_category_chk", sql`${table.category} in ('clergy', 'staff')`)],
);

export type ParishProfile = typeof parishProfile.$inferSelect;
export type ClergyStaffMember = typeof clergyStaff.$inferSelect;
