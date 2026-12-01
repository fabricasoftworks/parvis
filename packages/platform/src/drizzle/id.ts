import * as Schema from "effect/Schema";
import { customRandom } from "nanoid";
import { ulid } from "ulid";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const BODY_LENGTH = 26;

const randomBody = customRandom(ALPHABET, BODY_LENGTH, (size) =>
  crypto.getRandomValues(new Uint8Array(size)),
);

type PlatformIDKind = "nanoid" | "ulid";

interface PlatformIDEntry {
  readonly prefix: string;
  readonly kind: PlatformIDKind;
}

const registry = {
  tenant: { prefix: "tnt", kind: "nanoid" },
  domain: { prefix: "dom", kind: "nanoid" },
  migrationRun: { prefix: "mig", kind: "ulid" },
} as const satisfies Record<string, PlatformIDEntry>;

export type PlatformIDTable = keyof typeof registry;

const ID_PATTERN = /^([a-z]{3})_([0-9A-HJKMNP-TV-Z]{26})$/;
const tableByPrefix = new Map<string, PlatformIDTable>([
  ["tnt", "tenant"],
  ["dom", "domain"],
  ["mig", "migrationRun"],
]);

export function createPlatformID(table: PlatformIDTable): string {
  const entry: PlatformIDEntry = registry[table];
  const body = entry.kind === "ulid" ? ulid() : randomBody();
  return `${entry.prefix}_${body}`;
}

export function decodePlatformID(
  value: string,
): { readonly table: PlatformIDTable; readonly body: string } | undefined {
  const match = ID_PATTERN.exec(value);
  if (match === null) {
    return undefined;
  }
  const table = tableByPrefix.get(match[1] ?? "");
  if (table === undefined) {
    return undefined;
  }
  return { table, body: match[2] ?? "" };
}

export const PlatformIDSchema = (table: PlatformIDTable) =>
  Schema.String.check(
    Schema.makeFilter(
      (value) => decodePlatformID(value)?.table === table || `Expected a ${table} id`,
    ),
  );
