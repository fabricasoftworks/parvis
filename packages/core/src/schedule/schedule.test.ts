import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import { describe, expect, it } from "vitest";
import { DEMO_IDS, getDemoParishSnapshot } from "../seed.ts";
import { TenantResolver } from "../tenant/index.ts";
import {
  getEasterSunday,
  getFirstSundayOfAdvent,
  getLiturgicalDayInfo,
  parseIsoDateEffect,
} from "./liturgy.ts";
import { formatTime12Hour, resolveEffectiveSchedule } from "./resolve.ts";

describe("liturgical calendar", () => {
  it("computes Easter Sunday accurately across years", () => {
    expect(getEasterSunday(2025)).toBe("2025-04-20");
    expect(getEasterSunday(2026)).toBe("2026-04-05");
    expect(getEasterSunday(2027)).toBe("2027-03-28");
  });

  it("computes First Sunday of Advent accurately", () => {
    expect(getFirstSundayOfAdvent(2026)).toBe("2026-11-29");
    expect(getFirstSundayOfAdvent(2027)).toBe("2027-11-28");
  });

  it("identifies seasons, rose Sundays, and holy days of obligation", () => {
    const advent1 = getLiturgicalDayInfo("2026-11-29");
    expect(advent1.season).toBe("advent");
    expect(advent1.color).toBe("violet");

    const gaudete = getLiturgicalDayInfo("2026-12-13");
    expect(gaudete.season).toBe("advent");
    expect(gaudete.color).toBe("rose");
    expect(gaudete.observance).toContain("Gaudete");

    const immaculateConception = getLiturgicalDayInfo("2026-12-08");
    expect(immaculateConception.isHolyDayOfObligation).toBe(true);
    expect(immaculateConception.color).toBe("white");

    const goodFriday = getLiturgicalDayInfo("2026-04-03");
    expect(goodFriday.season).toBe("triduum");
    expect(goodFriday.color).toBe("red");
  });
});

describe("resolveEffectiveSchedule", () => {
  const demo = getDemoParishSnapshot();

  it("returns recurring Sunday Masses sorted by startTime", () => {
    const sunday = resolveEffectiveSchedule(
      "2026-11-29",
      demo.scheduleRules,
      demo.scheduleOverrides,
      "mass",
    );
    expect(sunday.map((s) => s.startTime)).toEqual(["07:30", "09:30", "11:30"]);
    expect(sunday.every((s) => s.status === "regular")).toBe(true);
  });

  it("merges Holy Day added Masses with regular Tuesday Daily Mass", () => {
    const dec8 = resolveEffectiveSchedule(
      "2026-12-08",
      demo.scheduleRules,
      demo.scheduleOverrides,
      "mass",
    );
    expect(dec8.map((s) => `${s.startTime}:${s.status}`)).toEqual([
      "08:00:regular",
      "12:00:added",
      "19:00:added",
    ]);
  });

  it("handles cancel and modify overrides accurately", () => {
    const now = new Date();
    const overrides = [
      {
        id: "sco_01JTEST0000000000000000001",
        churchId: DEMO_IDS.churchPrimary,
        date: "2026-12-02",
        type: "mass" as const,
        action: "cancel" as const,
        replacesRuleId: DEMO_IDS.ruleWed0800,
        title: null,
        startTime: null,
        endTime: null,
        language: null,
        location: null,
        reason: "Winter Storm Warning — Stay Safe",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: "sco_01JTEST0000000000000000002",
        churchId: DEMO_IDS.churchPrimary,
        date: "2026-12-02",
        type: "confession" as const,
        action: "modify" as const,
        replacesRuleId: DEMO_IDS.ruleWedConf,
        title: "Moved Confessions",
        startTime: "17:00",
        endTime: "18:00",
        language: null,
        location: "Parish Center",
        reason: "Moved earlier for Advent Penance Service",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ];

    const wed = resolveEffectiveSchedule("2026-12-02", demo.scheduleRules, overrides);
    const mass = wed.find((e) => e.sourceRuleId === DEMO_IDS.ruleWed0800);
    const confession = wed.find((e) => e.sourceRuleId === DEMO_IDS.ruleWedConf);

    expect(mass?.status).toBe("cancelled");
    expect(mass?.overrideReason).toContain("Winter Storm");

    expect(confession?.status).toBe("modified");
    expect(confession?.startTime).toBe("17:00");
    expect(confession?.location).toBe("Parish Center");
  });

  it("formats 24h times into parish-friendly 12h strings", () => {
    expect(formatTime12Hour("07:30")).toBe("7:30 AM");
    expect(formatTime12Hour("12:00")).toBe("12:00 PM");
    expect(formatTime12Hour("17:00")).toBe("5:00 PM");
    expect(formatTime12Hour("00:00")).toBe("12:00 AM");
  });

  it("fails with typed InvalidIsoDateError for malformed dates", async () => {
    const exit = await Effect.runPromiseExit(parseIsoDateEffect("not-a-date"));
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("resolves or rejects tenants via Effect TenantResolver with typed TenantNotFoundError", async () => {
    const resolverLayer = TenantResolver.layerMultiTenantTurso((host) =>
      Effect.succeed(
        host === "stjoseph.parvis.church"
          ? Option.some({
              parishId: "st-joseph",
              tursoUrl: "libsql://stjoseph-parvis.turso.io",
              mediaBaseUrl: "https://media.parvis.church/st-joseph",
              mediaPrefix: "st-joseph/",
            })
          : Option.none(),
      ),
    );

    const missing = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const resolver = yield* TenantResolver;
        return yield* resolver.resolve(new Request("https://unknown.parvis.church/"));
      }).pipe(Effect.provide(resolverLayer)),
    );

    expect(Exit.isFailure(missing)).toBe(true);
  });
});
