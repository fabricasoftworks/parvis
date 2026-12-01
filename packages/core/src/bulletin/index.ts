import { and, desc, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { requireParishEditor } from "../actor.ts";
import { ParvisDb, runDb, runDbExec } from "../drizzle/client.ts";
import { createID, IDSchema } from "../drizzle/id.ts";
import { EntityNotFoundError } from "../errors.ts";
import * as Media from "../media/index.ts";
import { mediaTombstones } from "../media/media.sql.ts";
import { bulletins } from "./bulletin.sql.ts";
import type { Bulletin } from "./bulletin.sql.ts";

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

export interface UploadBulletinInput {
  readonly title: string;
  readonly publishedForDate: string;
  readonly summary?: string | null | undefined;
  readonly filename: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
  readonly mediaBaseUrl?: string | undefined;
}

function sanitizeFilename(filename: string): string {
  const base = filename
    .toLowerCase()
    .replaceAll(/[^a-z0-9.-]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
  return base === "" ? "bulletin.pdf" : base;
}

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

/**
 * End-to-end bulletin PDF upload: writes PDF bytes to R2 (or local storage),
 * records the `media_objects` row, and publishes the linked `bulletins` record.
 */
export const uploadBulletin = Effect.fn("bulletin.uploadBulletin")(function* (
  input: UploadBulletinInput,
) {
  yield* requireParishEditor("bulletin.uploadBulletin");
  const safeName = sanitizeFilename(input.filename);
  const bulletinId = createID("bulletin");
  const objectKey = `bulletins/${input.publishedForDate}-${bulletinId.slice(-8).toLowerCase()}-${safeName}`;
  const mediaBase = (input.mediaBaseUrl ?? "/api/media").replace(/\/+$/, "");
  const publicUrl = `${mediaBase}/${objectKey}`;

  const media = yield* Media.uploadObject({
    objectKey,
    publicUrl,
    filename: input.filename,
    contentType: input.contentType,
    bytes: input.bytes,
    altText: input.title,
  });

  const { db } = yield* ParvisDb;
  const now = new Date();
  const row: Bulletin = {
    id: bulletinId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    title: input.title,
    publishedForDate: input.publishedForDate,
    mediaId: media.id,
    fileKey: media.objectKey,
    fileUrl: media.publicUrl,
    fileSizeBytes: media.sizeBytes,
    summary: input.summary ?? null,
    isPublished: true,
  };

  yield* runDbExec("bulletin.uploadInsert", () => db.insert(bulletins).values(row));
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
