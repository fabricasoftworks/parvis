import { createClient as createLibsqlClient, type Client } from "@libsql/client";
import { createClient as createWebLibsqlClient } from "@libsql/client/web";
import { drizzle as drizzleD1, type DrizzleD1Database } from "drizzle-orm/d1";
import { drizzle as drizzleLibsql, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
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

/**
 * Create a Drizzle client backed by a Cloudflare D1 binding.
 * Primary database driver for self-hosted parishes on Cloudflare.
 */
export function createD1Db(d1: D1Database): ParvisD1Database {
  return drizzleD1(d1, { schema });
}

/**
 * Create a Drizzle client backed by Turso / libSQL over HTTP (Workers-safe).
 * Primary database driver for multi-tenant hosted parishes on parvis.church.
 */
export function createTursoDb(config: TursoConnectionConfig): ParvisLibsqlDatabase {
  const client =
    config.authToken !== undefined
      ? createWebLibsqlClient({ url: config.url, authToken: config.authToken })
      : createWebLibsqlClient({ url: config.url });
  return drizzleLibsql(client, { schema });
}

/**
 * Create a Drizzle client backed by local SQLite (file: or :memory:) via libSQL.
 */
export function createLocalDb(url = "file:./.parvis-dev.db"): {
  readonly client: Client;
  readonly db: ParvisLibsqlDatabase;
  readonly close: () => void;
} {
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
 * Effect service providing the active parish's SQLite database (D1, Turso, or local).
 */
export class ParvisDb extends Context.Service<
  ParvisDb,
  {
    readonly db: ParvisDatabase;
    readonly rawClient?: Client | undefined;
  }
>()("@parvis/core/db/client/ParvisDb") {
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
