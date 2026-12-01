import { createClient as createLibsqlClient } from "@libsql/client";
import type { Client, ResultSet } from "@libsql/client";
import { createClient as createWebLibsqlClient } from "@libsql/client/web";
import { drizzle as drizzleD1 } from "drizzle-orm/d1";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { drizzle as drizzleLibsql } from "drizzle-orm/libsql";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { PlatformDbError } from "../errors.ts";
import { platformSchema } from "./schema.ts";

export type PlatformD1Database = DrizzleD1Database<typeof platformSchema>;
export type PlatformLibsqlDatabase = LibSQLDatabase<typeof platformSchema>;
export type PlatformDatabase = PlatformD1Database | PlatformLibsqlDatabase;

export interface PlatformTursoConfig {
  readonly url: string;
  readonly authToken?: string | undefined;
}

export function createPlatformD1Db(d1: D1Database): PlatformD1Database {
  return drizzleD1(d1, { schema: platformSchema });
}

export function createPlatformTursoDb(config: PlatformTursoConfig): PlatformLibsqlDatabase {
  const client =
    config.authToken !== undefined
      ? createWebLibsqlClient({ url: config.url, authToken: config.authToken })
      : createWebLibsqlClient({ url: config.url });
  return drizzleLibsql(client, { schema: platformSchema });
}

export const runPlatformDb = <A>(
  operation: string,
  thunk: () => PromiseLike<A>,
): Effect.Effect<A, PlatformDbError> =>
  Effect.tryPromise({
    try: () => Promise.resolve(thunk()),
    catch: (cause) => new PlatformDbError({ operation, cause }),
  });

export type PlatformSqliteExecResult = PromiseLike<D1Result> | PromiseLike<ResultSet>;

export const runPlatformDbExec = (
  operation: string,
  thunk: () => PlatformSqliteExecResult,
): Effect.Effect<void, PlatformDbError> =>
  Effect.tryPromise({
    try: async () => {
      await thunk();
    },
    catch: (cause) => new PlatformDbError({ operation, cause }),
  });

export class PlatformDb extends Context.Service<
  PlatformDb,
  {
    readonly db: PlatformDatabase;
    readonly rawClient?: Client | undefined;
  }
>()("@parvis/platform/drizzle/client/PlatformDb") {
  static layerD1 = (d1: D1Database): Layer.Layer<PlatformDb> =>
    Layer.succeed(PlatformDb, { db: createPlatformD1Db(d1) });

  static layerTurso = (config: PlatformTursoConfig): Layer.Layer<PlatformDb> =>
    Layer.sync(PlatformDb, () => ({ db: createPlatformTursoDb(config) }));

  static layerLocal = (url = "file:./.parvis-console-dev.db"): Layer.Layer<PlatformDb> =>
    Layer.effect(
      PlatformDb,
      Effect.acquireRelease(
        Effect.sync(() => {
          const client = createLibsqlClient({ url });
          return {
            db: drizzleLibsql(client, { schema: platformSchema }),
            rawClient: client,
          };
        }),
        ({ rawClient }) =>
          Effect.sync(() => {
            rawClient.close();
          }),
      ),
    );
}
