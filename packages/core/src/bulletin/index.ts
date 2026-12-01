import { and, desc, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { requireParishEditor } from "../actor.ts";
import { ParvisDb, runDb, runDbExec } from "../drizzle/client.ts";
import { createID, IDSchema } from "../drizzle/id.ts";
import { EntityNotFoundError } from "../errors.ts";
import { mediaTombstones } from "../media/media.sql.ts";
import { bulletins, type Bulletin } from "./bulletin.sql.ts";

export * from "./bulletin.sql.ts";

export const CreateBulletinInput = Schema.Struct({
  title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
  publishedForDate: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/)),
  mediaId: Schema.optional(Schema.NullOr(IDSchema("media"))),
  fileKey: Schema.String.check(Schema.isMinLength(1)),
  fileUrl: Schema.String.check(Schema.isMinLength(1)),
  fileSizeBytes: Schema.optional(Schema.NullOr(Schema.Int)),
  summary: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(600)))),
  isPublished: Schema.optional(Schema.Boolean),
});
export type CreateBulletinInput = typeof CreateBulletinInput.Type;

export const listPublished = Effect.fn("bulletin.listPublished")(function* (limit: number = 12) {
  const { db } = yield* ParvisDb;
  return yield* runDb("bulletin.listPublished", () =>
    db
      .select()
      .from(bulletins)
      .where(and(eq(bulletins.isPublished, true), isNull(bulletins.deletedAt)))
      .orderBy(desc(bulletins.publishedForDate))
      .limit(limit),
  );
});

export const create = Effect.fn("bulletin.create")(function* (input: CreateBulletinInput) {
  yield* requireParishEditor("bulletin.create");
  const { db } = yield* ParvisDb;
  const now = new Date();
  const row: Bulletin = {
    id: createID("bulletin"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    title: input.title,
    publishedForDate: input.publishedForDate,
    mediaId: input.mediaId ?? null,
    fileKey: input.fileKey,
    fileUrl: input.fileUrl,
    fileSizeBytes: input.fileSizeBytes ?? null,
    summary: input.summary ?? null,
    isPublished: input.isPublished ?? true,
  };
  yield* runDbExec("bulletin.create", () => db.insert(bulletins).values(row));
  return row;
});

export const softDelete = Effect.fn("bulletin.softDelete")(function* (bulletinId: string) {
  yield* requireParishEditor("bulletin.softDelete");
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("bulletin.find", () =>
    db
      .select()
      .from(bulletins)
      .where(and(eq(bulletins.id, bulletinId), isNull(bulletins.deletedAt)))
      .limit(1),
  );
  const existing = rows[0];
  if (existing === undefined) {
    return yield* new EntityNotFoundError({ entity: "bulletin", id: bulletinId });
  }
  const now = new Date();
  yield* runDbExec("bulletin.softDelete", () =>
    db
      .update(bulletins)
      .set({ deletedAt: now, updatedAt: now, isPublished: false })
      .where(eq(bulletins.id, bulletinId)),
  );
  yield* runDbExec("bulletin.enqueueTombstone", () =>
    db.insert(mediaTombstones).values({
      id: createID("mediaTombstone"),
      objectKey: existing.fileKey,
      reason: `bulletin_deleted:${bulletinId}`,
      createdAt: now,
      sweptAt: null,
    }),
  );
  return bulletinId;
});
