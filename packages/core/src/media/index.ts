import { and, eq, isNull } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { requireParishEditor } from "../actor.ts";
import { ParvisDb, runDb, runDbExec } from "../drizzle/client.ts";
import { createID } from "../drizzle/id.ts";
import { EntityNotFoundError, StorageError } from "../errors.ts";
import { mediaObjects, mediaTombstones, type MediaObject } from "./media.sql.ts";

export * from "./media.sql.ts";

export interface PutObjectInput {
  readonly key: string;
  readonly body: ArrayBuffer | Uint8Array | string;
  readonly contentType: string;
}

export interface MediaStorageShape {
  readonly put: (input: PutObjectInput) => Effect.Effect<void, StorageError>;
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
      delete: Effect.fn("MediaStorage.r2.delete")(function* (key: string) {
        yield* Effect.tryPromise({
          try: () => bucket.delete(key),
          catch: (cause) => new StorageError({ operation: "delete", key, cause }),
        });
      }),
    });

  static layerMemory = (): Layer.Layer<MediaStorage> =>
    Layer.sync(MediaStorage, () => {
      const store = new Map<string, PutObjectInput>();
      return {
        put: (input: PutObjectInput) =>
          Effect.sync(() => {
            store.set(input.key, input);
          }),
        delete: (key: string) =>
          Effect.sync(() => {
            store.delete(key);
          }),
      };
    });
}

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
