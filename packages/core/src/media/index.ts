import { and, eq, isNull } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { requireParishEditor } from "../actor.ts";
import { ParvisDb, runDb, runDbExec } from "../drizzle/client.ts";
import { createID } from "../drizzle/id.ts";
import { EntityNotFoundError, StorageError } from "../errors.ts";
import { mediaObjects, mediaTombstones } from "./media.sql.ts";
import type { MediaObject } from "./media.sql.ts";

export * from "./media.sql.ts";

export interface PutObjectInput {
  readonly key: string;
  readonly body: Uint8Array;
  readonly contentType: string;
}

export interface StoredObject {
  readonly body: Uint8Array;
  readonly contentType: string;
  readonly sizeBytes: number;
}

export interface MediaStorageShape {
  readonly put: (input: PutObjectInput) => Effect.Effect<void, StorageError>;
  readonly get: (key: string) => Effect.Effect<Option.Option<StoredObject>, StorageError>;
  readonly delete: (key: string) => Effect.Effect<void, StorageError>;
}

/**
 * Effect v4 object storage service for parish media (Cloudflare R2 in prod, in-memory for tests).
 */
export class MediaStorage extends Context.Service<MediaStorage, MediaStorageShape>()(
  "@parvis/core/media/MediaStorage",
) {
  static layerR2 = (bucket: R2Bucket): Layer.Layer<MediaStorage> =>
    Layer.succeed(MediaStorage, {
      put: Effect.fn("MediaStorage.r2.put")(function* (input: PutObjectInput) {
        yield* Effect.tryPromise({
          try: () =>
            bucket.put(input.key, input.body, {
              httpMetadata: { contentType: input.contentType },
            }),
          catch: (cause) => new StorageError({ operation: "put", key: input.key, cause }),
        });
      }),
      get: Effect.fn("MediaStorage.r2.get")(function* (key: string) {
        const obj = yield* Effect.tryPromise({
          try: () => bucket.get(key),
          catch: (cause) => new StorageError({ operation: "get", key, cause }),
        });
        if (obj === null) {
          return Option.none();
        }
        const buffer = yield* Effect.tryPromise({
          try: () => obj.arrayBuffer(),
          catch: (cause) => new StorageError({ operation: "get.arrayBuffer", key, cause }),
        });
        return Option.some({
          body: new Uint8Array(buffer),
          contentType: obj.httpMetadata?.contentType ?? "application/octet-stream",
          sizeBytes: obj.size,
        });
      }),
      delete: Effect.fn("MediaStorage.r2.delete")(function* (key: string) {
        yield* Effect.tryPromise({
          try: () => bucket.delete(key),
          catch: (cause) => new StorageError({ operation: "delete", key, cause }),
        });
      }),
    });

  static layerMemory = (): Layer.Layer<MediaStorage> =>
    Layer.sync(MediaStorage, () => {
      const store = new Map<string, StoredObject>();
      return {
        put: (input: PutObjectInput) =>
          Effect.sync(() => {
            store.set(input.key, {
              body: input.body,
              contentType: input.contentType,
              sizeBytes: input.body.byteLength,
            });
          }),
        get: (key: string) => Effect.sync(() => Option.fromNullishOr(store.get(key))),
        delete: (key: string) =>
          Effect.sync(() => {
            store.delete(key);
          }),
      };
    });
}

export interface UploadMediaInput {
  readonly objectKey: string;
  readonly publicUrl: string;
  readonly filename: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
  readonly altText?: string | null | undefined;
}

/**
 * Upload raw bytes to `MediaStorage` (R2 or local dev layer) and record the asset in `media_objects`.
 */
export const uploadObject = Effect.fn("media.uploadObject")(function* (input: UploadMediaInput) {
  yield* requireParishEditor("media.uploadObject");
  const { db } = yield* ParvisDb;
  const storage = yield* MediaStorage;

  yield* storage.put({
    key: input.objectKey,
    body: input.bytes,
    contentType: input.contentType,
  });

  const now = new Date();
  const row: MediaObject = {
    id: createID("media"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    objectKey: input.objectKey,
    publicUrl: input.publicUrl,
    filename: input.filename,
    contentType: input.contentType,
    sizeBytes: input.bytes.byteLength,
    altText: input.altText ?? null,
  };

  yield* runDbExec("media.insertObject", () => db.insert(mediaObjects).values(row));
  return row;
});

/**
 * Soft-delete a media object and enqueue an append-only tombstone for R2 sweeping.
 */
export const softDeleteMedia = Effect.fn("media.softDelete")(function* (
  mediaId: string,
  reason: string = "deleted_by_editor",
) {
  yield* requireParishEditor("media.softDelete");
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("media.find", () =>
    db
      .select()
      .from(mediaObjects)
      .where(and(eq(mediaObjects.id, mediaId), isNull(mediaObjects.deletedAt)))
      .limit(1),
  );
  const existing: MediaObject | undefined = rows[0];
  if (existing === undefined) {
    return yield* new EntityNotFoundError({ entity: "media", id: mediaId });
  }
  const now = new Date();
  yield* runDbExec("media.softDelete", () =>
    db
      .update(mediaObjects)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(mediaObjects.id, mediaId)),
  );
  yield* runDbExec("media.enqueueTombstone", () =>
    db.insert(mediaTombstones).values({
      id: createID("mediaTombstone"),
      objectKey: existing.objectKey,
      reason,
      createdAt: now,
      sweptAt: null,
    }),
  );
  return mediaId;
});

/**
 * Sweep pending R2 tombstones and mark them as swept.
 */
export const sweepPendingTombstones = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  const storage = yield* MediaStorage;
  const pending = yield* runDb("media.listPendingTombstones", () =>
    db.select().from(mediaTombstones).where(isNull(mediaTombstones.sweptAt)).limit(50),
  );

  yield* Effect.forEach(pending, (tombstone) =>
    Effect.gen(function* () {
      yield* storage.delete(tombstone.objectKey);
      yield* runDbExec("media.markTombstoneSwept", () =>
        db
          .update(mediaTombstones)
          .set({ sweptAt: new Date() })
          .where(eq(mediaTombstones.id, tombstone.id)),
      );
    }),
  );

  return pending.length;
});
