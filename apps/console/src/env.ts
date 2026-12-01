import type { ConsoleEnv } from "../../../infra/console.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isD1Database(value: unknown): value is D1Database {
  return isRecord(value) && typeof value["prepare"] === "function";
}

function isKVNamespace(value: unknown): value is KVNamespace {
  return (
    isRecord(value) && typeof value["get"] === "function" && typeof value["put"] === "function"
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
    if (!isRecord(mod) || !isRecord(mod["env"])) {
      return {};
    }
    const rawEnv = mod["env"];
    const result: { CONSOLE_DB?: D1Database; TENANT_ROUTES?: KVNamespace } = {};
    if (isD1Database(rawEnv["CONSOLE_DB"])) {
      result.CONSOLE_DB = rawEnv["CONSOLE_DB"];
    }
    if (isKVNamespace(rawEnv["TENANT_ROUTES"])) {
      result.TENANT_ROUTES = rawEnv["TENANT_ROUTES"];
    }
    return result;
  } catch {
    return {};
  }
}

export type { ConsoleEnv };
