import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";
import { createID, decodeID, IDSchema } from "./id.ts";

describe("prefixed ID registry", () => {
  it("creates and decodes 30-character Crockford base32 prefixed IDs", () => {
    const bulletinId = createID("bulletin");
    expect(bulletinId).toMatch(/^bul_[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(bulletinId).toHaveLength(30);

    const decoded = decodeID(bulletinId);
    expect(decoded?.table).toBe("bulletin");
    expect(decoded?.body).toHaveLength(26);
  });

  it("generates ULIDs for append-only tombstone records", () => {
    const first = createID("mediaTombstone");
    expect(first.startsWith("mtb_")).toBe(true);
    expect(decodeID(first)?.table).toBe("mediaTombstone");
  });

  it("validates table-scoped IDs with Effect IDSchema", () => {
    const decodeGroupId = Schema.decodeUnknownSync(IDSchema("group"));
    const groupId = createID("group");
    const bulletinId = createID("bulletin");

    expect(decodeGroupId(groupId)).toBe(groupId);
    expect(() => decodeGroupId(bulletinId)).toThrow(/Expected a group id/);
    expect(() => decodeGroupId("not-a-valid-id")).toThrow(/Expected a group id/);
  });
});
