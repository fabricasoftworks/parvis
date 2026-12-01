import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { id, timestampColumn, timestamps } from "../drizzle/types.ts";

/**
 * Uploaded parish assets (bulletin PDFs, photos, audio homilies) backed by Cloudflare R2.
 */
export const mediaObjects = sqliteTable(
  "media_objects",
  {
    ...id("media"),
    ...timestamps,
    objectKey: text("object_key").notNull(),
    publicUrl: text("public_url").notNull(),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    altText: text("alt_text"),
  },
  (table) => [uniqueIndex("media_objects_key_uidx").on(table.objectKey)],
);

/**
 * Append-only R2 tombstone queue (inspired by farms/core image tombstones).
 * Soft-deleting a media object records a tombstone so background sweepers can
 * safely delete the underlying R2 object after any retention window.
 */
export const mediaTombstones = sqliteTable(
  "media_tombstones",
  {
    ...id("mediaTombstone"),
    objectKey: text("object_key").notNull(),
    reason: text("reason").notNull(),
    createdAt: timestampColumn("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
    sweptAt: timestampColumn("swept_at"),
  },
  (table) => [index("media_tombstones_swept_idx").on(table.sweptAt)],
);

export type MediaObject = typeof mediaObjects.$inferSelect;
export type MediaTombstone = typeof mediaTombstones.$inferSelect;
