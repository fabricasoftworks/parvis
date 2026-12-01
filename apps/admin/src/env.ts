import type { AdminEnv } from "../../../alchemy.run.ts";

function isD1Database(value: unknown): value is D1Database {
  return (
    typeof value === "object" &&
    value !== null &&
    "prepare" in value &&
    typeof value.prepare === "function"
  );
}

function isR2Bucket(value: unknown): value is R2Bucket {
  return (
    typeof value === "object" &&
    value !== null &&
    "put" in value &&
    typeof value.put === "function" &&
    "get" in value &&
    typeof value.get === "function" &&
    "delete" in value &&
    typeof value.delete === "function"
  );
}

export interface RuntimeAdminEnv {
  readonly DB?: D1Database | undefined;
  readonly MEDIA?: R2Bucket | undefined;
  readonly BETTER_AUTH_SECRET?: string | undefined;
}

/**
 * Lazy Cloudflare Workers env accessor for TanStack Start.
 * Narrowed safely with runtime type guards instead of unsafe casts.
 */
export async function getCloudflareEnv(): Promise<RuntimeAdminEnv> {
  try {
    const cfSpecifier = "cloudflare:workers";
    const mod: unknown = await import(/* @vite-ignore */ cfSpecifier);
    if (typeof mod !== "object" || mod === null || !("env" in mod)) {
      return {};
    }
    const rawEnv = mod.env;
    if (typeof rawEnv !== "object" || rawEnv === null) {
      return {};
    }
    return {
      DB: "DB" in rawEnv && isD1Database(rawEnv.DB) ? rawEnv.DB : undefined,
      MEDIA: "MEDIA" in rawEnv && isR2Bucket(rawEnv.MEDIA) ? rawEnv.MEDIA : undefined,
      BETTER_AUTH_SECRET:
        "BETTER_AUTH_SECRET" in rawEnv && typeof rawEnv.BETTER_AUTH_SECRET === "string"
          ? rawEnv.BETTER_AUTH_SECRET
          : undefined,
    };
  } catch {
    return {};
  }
}

export type { AdminEnv };
