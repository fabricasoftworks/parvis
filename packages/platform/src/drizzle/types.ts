import { integer, text } from "drizzle-orm/sqlite-core";
import { createPlatformID } from "./id.ts";
import type { PlatformIDTable } from "./id.ts";

export const prefixedID = (name: string) => text(name);

export const id = (table: PlatformIDTable) => ({
  get id() {
    return prefixedID("id")
      .primaryKey()
      .$defaultFn(() => createPlatformID(table));
  },
});

export const timestampColumn = (name: string) => integer(name, { mode: "timestamp_ms" });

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
