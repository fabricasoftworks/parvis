import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import {
  createD1Db,
  createTursoDb,
  type ParvisDatabase,
  type TursoConnectionConfig,
} from "../db/client.ts";
import { TenantNotFoundError } from "../errors.ts";

/**
 * Resolved per-request parish context.
 *
 * Self-hosted parishes use a single Cloudflare D1 binding (or single Turso DB).
 * The parvis.church hosted control plane plugs in a multi-tenant resolver that
 * maps the incoming request Host header to an isolated Turso database and R2 prefix.
 */
export interface TenantContext {
  readonly parishId: string;
  readonly hostname: string;
  readonly db: ParvisDatabase;
  readonly mediaBaseUrl: string;
  readonly mediaPrefix: string;
}

export interface TenantResolverShape {
  readonly resolve: (request: Request) => Effect.Effect<TenantContext, TenantNotFoundError>;
}

export interface SingleParishD1Config {
  readonly parishId?: string | undefined;
  readonly d1: D1Database;
  readonly mediaBaseUrl?: string | undefined;
  readonly mediaPrefix?: string | undefined;
}

export interface SingleParishTursoConfig {
  readonly parishId?: string | undefined;
  readonly turso: TursoConnectionConfig;
  readonly mediaBaseUrl?: string | undefined;
  readonly mediaPrefix?: string | undefined;
}

export interface HostedTenantRecord {
  readonly parishId: string;
  readonly tursoUrl: string;
  readonly tursoAuthToken?: string | undefined;
  readonly mediaBaseUrl: string;
  readonly mediaPrefix: string;
}

/**
 * Effect v4 service resolving the active parish tenant for an HTTP request.
 */
export class TenantResolver extends Context.Service<TenantResolver, TenantResolverShape>()(
  "@parvis/core/tenant/resolver/TenantResolver",
) {
  /**
   * Default open-source self-hosting resolver backed by a single Cloudflare D1 binding.
   */
  static layerSingleParishD1 = (config: SingleParishD1Config): Layer.Layer<TenantResolver> =>
    Layer.sync(TenantResolver, () => {
      const db = createD1Db(config.d1);
      return {
        resolve: (request: Request) =>
          Effect.sync(() => ({
            parishId: config.parishId ?? "primary",
            hostname: new URL(request.url).hostname,
            db,
            mediaBaseUrl: config.mediaBaseUrl ?? "/media",
            mediaPrefix: config.mediaPrefix ?? "",
          })),
      };
    });

  /**
   * Single-parish resolver backed by a Turso / libSQL database.
   */
  static layerSingleParishTurso = (config: SingleParishTursoConfig): Layer.Layer<TenantResolver> =>
    Layer.sync(TenantResolver, () => {
      const db = createTursoDb(config.turso);
      return {
        resolve: (request: Request) =>
          Effect.sync(() => ({
            parishId: config.parishId ?? "primary",
            hostname: new URL(request.url).hostname,
            db,
            mediaBaseUrl: config.mediaBaseUrl ?? "/media",
            mediaPrefix: config.mediaPrefix ?? "",
          })),
      };
    });

  /**
   * Multi-tenant Turso resolver seam for hosted control planes (e.g. parvis.church).
   */
  static layerMultiTenantTurso = (
    lookupByHost: (hostname: string) => Effect.Effect<Option.Option<HostedTenantRecord>>,
  ): Layer.Layer<TenantResolver> =>
    Layer.succeed(TenantResolver, {
      resolve: Effect.fn("TenantResolver.resolve")(function* (request: Request) {
        const hostname = new URL(request.url).hostname.toLowerCase();
        const maybeTenant = yield* lookupByHost(hostname);
        if (Option.isNone(maybeTenant)) {
          return yield* new TenantNotFoundError({ hostname });
        }
        const tenant = maybeTenant.value;
        return {
          parishId: tenant.parishId,
          hostname,
          db: createTursoDb({
            url: tenant.tursoUrl,
            authToken: tenant.tursoAuthToken,
          }),
          mediaBaseUrl: tenant.mediaBaseUrl,
          mediaPrefix: tenant.mediaPrefix,
        };
      }),
    });
}
