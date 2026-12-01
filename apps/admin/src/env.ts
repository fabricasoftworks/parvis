import type { AdminEnv } from "../../../alchemy.run.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isD1Database(value: unknown): value is D1Database {
  return isRecord(value) && typeof value["prepare"] === "function";
}

export interface RuntimeAdminEnv {
  readonly DB?: D1Database | undefined;
  readonly BETTER_AUTH_SECRET?: string | undefined;
}

/**
 * Lazy Cloudflare Workers env accessor for TanStack Start.
 *
 * Per Alchemy's TanStack Start guide, top-level `import { env } from "cloudflare:workers"`
 * fails when Vite evaluates route modules outside a Workers request context during local dev.
 * This helper resolves `cloudflare:workers` on demand inside server handlers and narrows
 * runtime bindings safely with type guards instead of unsafe casts.
 */
export async function getCloudflareEnv(): Promise<RuntimeAdminEnv> {
  try {
    const cfSpecifier = "cloudflare:workers";
    const mod: unknown = await import(/* @vite-ignore */ cfSpecifier);
    if (!isRecord(mod) || !isRecord(mod["env"])) {
      return {};
    }
    const rawEnv = mod["env"];
    const result: { DB?: D1Database; BETTER_AUTH_SECRET?: string } = {};
    if (isD1Database(rawEnv["DB"])) {
      result.DB = rawEnv["DB"];
    }
    if (typeof rawEnv["BETTER_AUTH_SECRET"] === "string") {
      result.BETTER_AUTH_SECRET = rawEnv["BETTER_AUTH_SECRET"];
    }
    return result;
  } catch {
    return {};
  }
}

export type { AdminEnv };
