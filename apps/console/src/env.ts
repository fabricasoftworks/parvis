import type { ConsoleEnv } from "../../../infra/console.ts";

function isD1Database(value: unknown): value is D1Database {
  return (
    typeof value === "object" &&
    value !== null &&
    "prepare" in value &&
    typeof value.prepare === "function"
  );
}

function isKVNamespace(value: unknown): value is KVNamespace {
  return (
    typeof value === "object" &&
    value !== null &&
    "get" in value &&
    typeof value.get === "function" &&
    "put" in value &&
    typeof value.put === "function"
  );
}

export interface RuntimeConsoleEnv {
  readonly CONSOLE_DB?: D1Database | undefined;
  readonly TENANT_ROUTES?: KVNamespace | undefined;
}

export async function getConsoleCloudflareEnv(): Promise<RuntimeConsoleEnv> {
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
      CONSOLE_DB:
        "CONSOLE_DB" in rawEnv && isD1Database(rawEnv.CONSOLE_DB) ? rawEnv.CONSOLE_DB : undefined,
      TENANT_ROUTES:
        "TENANT_ROUTES" in rawEnv && isKVNamespace(rawEnv.TENANT_ROUTES)
          ? rawEnv.TENANT_ROUTES
          : undefined,
    };
  } catch {
    return {};
  }
}

export type { ConsoleEnv };
