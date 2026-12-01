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
import { DatabaseError } from "../errors.ts";
import { schema } from "./schema.ts";

/**
 * Unified SQLite Drizzle database type shared across:
 * - Self-hosted Cloudflare D1 (primary for self-hosters)
 * - Hosted Turso / libSQL (primary for parvis.church multi-tenant control plane)
 * - Local SQLite / libSQL (development & unit tests)
 */
export type ParvisD1Database = DrizzleD1Database<typeof schema>;
export type ParvisLibsqlDatabase = LibSQLDatabase<typeof schema>;
export type ParvisDatabase = ParvisD1Database | ParvisLibsqlDatabase;

export interface TursoConnectionConfig {
  readonly url: string;
  readonly authToken?: string | undefined;
}

export function createD1Db(d1: D1Database): ParvisD1Database {
  return drizzleD1(d1, { schema });
}

export function createTursoDb(config: TursoConnectionConfig): ParvisLibsqlDatabase {
  const client =
    config.authToken !== undefined
      ? createWebLibsqlClient({ url: config.url, authToken: config.authToken })
      : createWebLibsqlClient({ url: config.url });
  return drizzleLibsql(client, { schema });
}

export interface LocalDbHandle {
  readonly client: Client;
  readonly db: ParvisLibsqlDatabase;
  readonly close: () => void;
}

export function createLocalDb(url = "file:./.parvis-dev.db"): LocalDbHandle {
  const client = createLibsqlClient({ url });
  return {
    client,
    db: drizzleLibsql(client, { schema }),
    close: () => {
      client.close();
    },
  };
}

/**
 * Execute a Drizzle query against SQLite (D1 or libSQL),
 * capturing driver failures into a typed `DatabaseError`.
 */
export const runDb = <A>(
  operation: string,
  thunk: () => PromiseLike<A>,
): Effect.Effect<A, DatabaseError> =>
  Effect.tryPromise({
    try: () => Promise.resolve(thunk()),
    catch: (cause) => new DatabaseError({ operation, cause }),
  });

export type SqliteExecResult = PromiseLike<D1Result> | PromiseLike<ResultSet>;

/**
 * Execute a Drizzle write statement (INSERT/UPDATE/DELETE) ignoring driver-specific
 * metadata differences (`D1Result` vs libSQL `ResultSet`).
 */
export const runDbExec = (
  operation: string,
  thunk: () => SqliteExecResult,
): Effect.Effect<void, DatabaseError> =>
  Effect.tryPromise({
    try: async () => {
      await thunk();
    },
    catch: (cause) => new DatabaseError({ operation, cause }),
  });

/**
 * Effect v4 service providing the active parish's SQLite database.
 */
export class ParvisDb extends Context.Service<
  ParvisDb,
  {
    readonly db: ParvisDatabase;
    readonly rawClient?: Client | undefined;
  }
>()("@parvis/core/drizzle/client/ParvisDb") {
  static layerD1 = (d1: D1Database): Layer.Layer<ParvisDb> =>
    Layer.succeed(ParvisDb, { db: createD1Db(d1) });

  static layerTurso = (config: TursoConnectionConfig): Layer.Layer<ParvisDb> =>
    Layer.sync(ParvisDb, () => ({ db: createTursoDb(config) }));

  static layerLocal = (url = "file:./.parvis-dev.db"): Layer.Layer<ParvisDb> =>
    Layer.effect(
      ParvisDb,
      Effect.acquireRelease(
        Effect.sync(() => {
          const { client, db } = createLocalDb(url);
          return { db, rawClient: client };
        }),
        ({ rawClient }) =>
          Effect.sync(() => {
            rawClient.close();
          }),
      ),
    );
}
