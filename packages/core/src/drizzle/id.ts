import * as Schema from "effect/Schema";
import { customRandom } from "nanoid";
import { ulid } from "ulid";

// Crockford base32 (ULID alphabet): no `-` or `_`, 26-char body -> `xxx_<26>` = 30 chars.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const BODY_LENGTH = 26;

// Web Crypto random source so ID generation works in Cloudflare Workers & Node alike.
const randomBody = customRandom(ALPHABET, BODY_LENGTH, (size) =>
  crypto.getRandomValues(new Uint8Array(size)),
);

type IDKind = "nanoid" | "ulid";

interface IDEntry {
  readonly prefix: string;
  readonly kind: IDKind;
  readonly legacyPrefixes?: ReadonlyArray<string> | undefined;
}

/**
 * Central prefix registry for all Parvis entity tables.
 * - `nanoid`: default for mutable records so IDs don't leak creation timestamps.
 * - `ulid`: reserved for append-only records (e.g. media tombstones, future audit logs).
 */
const registry = {
  user: { prefix: "usr", kind: "nanoid" },
  church: { prefix: "chr", kind: "nanoid" },
  clergyStaff: { prefix: "stf", kind: "nanoid" },
  group: { prefix: "grp", kind: "nanoid" },
  groupMembership: { prefix: "gmb", kind: "nanoid" },
  scheduleRule: { prefix: "scr", kind: "nanoid" },
  scheduleOverride: { prefix: "sco", kind: "nanoid" },
  bulletin: { prefix: "bul", kind: "nanoid" },
  media: { prefix: "med", kind: "nanoid" },
  mediaTombstone: { prefix: "mtb", kind: "ulid" },
  announcement: { prefix: "ann", kind: "nanoid" },
  page: { prefix: "pag", kind: "nanoid" },
} as const satisfies Record<string, IDEntry>;

export type IDTable = keyof typeof registry;

function isIDTable(key: string): key is IDTable {
  return Object.hasOwn(registry, key);
}

const tableByPrefix = new Map<string, IDTable>();

for (const table of Object.keys(registry)) {
  if (!isIDTable(table)) {
    throw new Error(`ID registry key "${table}" is not an ID table`);
  }
  const entry: IDEntry = registry[table];
  for (const prefix of [entry.prefix, ...(entry.legacyPrefixes ?? [])]) {
    if (!/^[a-z]{3}$/.test(prefix)) {
      throw new Error(`ID prefix "${prefix}" for "${table}" must be 3 lowercase letters`);
    }
    const existing = tableByPrefix.get(prefix);
    if (existing !== undefined) {
      throw new Error(`ID prefix "${prefix}" is used by both "${existing}" and "${table}"`);
    }
    tableByPrefix.set(prefix, table);
  }
}

const ID_PATTERN = /^([a-z]{3})_([0-9A-HJKMNP-TV-Z]{26})$/;

export function createID(table: IDTable): string {
  const entry: IDEntry = registry[table];
  const body = entry.kind === "ulid" ? ulid() : randomBody();
  return `${entry.prefix}_${body}`;
}

export function decodeID(
  value: string,
): { readonly table: IDTable; readonly body: string } | undefined {
  const match = ID_PATTERN.exec(value);
  if (match === null) {
    return undefined;
  }
  const prefix = match[1] ?? "";
  const body = match[2] ?? "";
  const table = tableByPrefix.get(prefix);
  if (table === undefined) {
    return undefined;
  }
  return { table, body };
}

export const IDSchema = (table: IDTable) =>
  Schema.String.check(
    Schema.makeFilter((value) => decodeID(value)?.table === table || `Expected a ${table} id`),
  );
