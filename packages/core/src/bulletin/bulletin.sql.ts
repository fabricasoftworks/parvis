import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { id, prefixedID, timestamps } from "../drizzle/types.ts";
import { mediaObjects } from "../media/media.sql.ts";

/**
 * First-class Weekly Parish Bulletins domain table.
 */
export const bulletins = sqliteTable(
  "bulletins",
  {
    ...id("bulletin"),
    ...timestamps,
    title: text("title").notNull(),
    /** Sunday date the bulletin is for: "YYYY-MM-DD" */
    publishedForDate: text("published_for_date").notNull(),
    /** Optional FK to media_objects once uploaded via MediaStorage */
    mediaId: prefixedID("media_id").references(() => mediaObjects.id, {
      onDelete: "set null",
    }),
    fileKey: text("file_key").notNull(),
    fileUrl: text("file_url").notNull(),
    fileSizeBytes: integer("file_size_bytes"),
    summary: text("summary"),
    isPublished: integer("is_published", { mode: "boolean" }).notNull().default(true),
  },
  (table) => [index("bulletins_date_idx").on(table.publishedForDate)],
);

export type Bulletin = typeof bulletins.$inferSelect;
