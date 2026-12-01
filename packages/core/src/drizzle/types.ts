import { integer, text } from "drizzle-orm/sqlite-core";
import { createID } from "./id.ts";
import type { IDTable } from "./id.ts";

/**
 * Prefixed ID column helper for SQLite (`xxx_<26 chars>` = 30 chars).
 */
export const prefixedID = (name: string) => text(name);

/**
 * Primary key column helper backed by the central prefixed ID registry.
 */
export const id = (table: IDTable) => ({
  get id() {
    return prefixedID("id")
      .primaryKey()
      .$defaultFn(() => createID(table));
  },
});

export const timestampColumn = (name: string) => integer(name, { mode: "timestamp_ms" });

/**
 * Standard lifecycle timestamps with soft-delete support (`deletedAt`).
 * Public queries filter on `isNull(table.deletedAt)`.
 */
export const timestamps = {
  createdAt: timestampColumn("created_at")
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: timestampColumn("updated_at")
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date()),
  deletedAt: timestampColumn("deleted_at"),
};
