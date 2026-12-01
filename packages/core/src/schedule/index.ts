import { and, asc, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { requireParishEditor } from "../actor.ts";
import { ParvisDb, runDb, runDbExec } from "../drizzle/client.ts";
import { createID, IDSchema } from "../drizzle/id.ts";
import { EntityNotFoundError } from "../errors.ts";
import {
  scheduleOverrideActionValues,
  scheduleOverrides,
  scheduleRules,
  scheduleTypeValues,
} from "./schedule.sql.ts";
import type { ScheduleOverride, ScheduleRule } from "./schedule.sql.ts";

export * from "./liturgy.ts";
export * from "./resolve.ts";
export * from "./schedule.sql.ts";

const Time24Schema = Schema.String.check(Schema.isPattern(/^([01]\d|2[0-3]):[0-5]\d$/));
const IsoDateStringSchema = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/));

export const CreateScheduleRuleInput = Schema.Struct({
  churchId: Schema.optional(Schema.NullOr(IDSchema("church"))),
  type: Schema.Literals(scheduleTypeValues),
  title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(160)),
  dayOfWeek: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 6 })),
  startTime: Time24Schema,
  endTime: Schema.optional(Schema.NullOr(Time24Schema)),
  language: Schema.optional(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(60))),
  location: Schema.optional(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(120))),
  notes: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(400)))),
  isVigil: Schema.optional(Schema.Boolean),
});
export type CreateScheduleRuleInput = typeof CreateScheduleRuleInput.Type;

export const CreateScheduleOverrideInput = Schema.Struct({
  churchId: Schema.optional(Schema.NullOr(IDSchema("church"))),
  date: IsoDateStringSchema,
  type: Schema.Literals(scheduleTypeValues),
  action: Schema.Literals(scheduleOverrideActionValues),
  replacesRuleId: Schema.optional(Schema.NullOr(IDSchema("scheduleRule"))),
  title: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(160)))),
  startTime: Schema.optional(Schema.NullOr(Time24Schema)),
  endTime: Schema.optional(Schema.NullOr(Time24Schema)),
  language: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(60)))),
  location: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(120)))),
  reason: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(240)),
});
export type CreateScheduleOverrideInput = typeof CreateScheduleOverrideInput.Type;

export const listActiveRules = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  return yield* runDb("schedule.listActiveRules", () =>
    db
      .select()
      .from(scheduleRules)
      .where(and(eq(scheduleRules.isActive, true), isNull(scheduleRules.deletedAt)))
      .orderBy(asc(scheduleRules.dayOfWeek), asc(scheduleRules.startTime)),
  );
});

export const listOverrides = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  return yield* runDb("schedule.listOverrides", () =>
    db
      .select()
      .from(scheduleOverrides)
      .where(isNull(scheduleOverrides.deletedAt))
      .orderBy(asc(scheduleOverrides.date), asc(scheduleOverrides.startTime)),
  );
});

export const createRule = Effect.fn("schedule.createRule")(function* (
  input: CreateScheduleRuleInput,
) {
  yield* requireParishEditor("schedule.createRule");
  const { db } = yield* ParvisDb;
  const now = new Date();
  const row: ScheduleRule = {
    id: createID("scheduleRule"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    churchId: input.churchId ?? null,
    type: input.type,
    title: input.title,
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime,
    endTime: input.endTime ?? null,
    language: input.language ?? "English",
    location: input.location ?? "Main Church",
    notes: input.notes ?? null,
    isVigil: input.isVigil ?? false,
    isActive: true,
  };
  yield* runDbExec("schedule.createRule", () => db.insert(scheduleRules).values(row));
  return row;
});

export const softDeleteRule = Effect.fn("schedule.softDeleteRule")(function* (ruleId: string) {
  yield* requireParishEditor("schedule.softDeleteRule");
  const { db } = yield* ParvisDb;
  const now = new Date();
  const existing = yield* runDb("schedule.findRule", () =>
    db
      .select()
      .from(scheduleRules)
      .where(and(eq(scheduleRules.id, ruleId), isNull(scheduleRules.deletedAt)))
      .limit(1),
  );
  if (existing[0] === undefined) {
    return yield* new EntityNotFoundError({ entity: "scheduleRule", id: ruleId });
  }
  yield* runDbExec("schedule.softDeleteRule", () =>
    db
      .update(scheduleRules)
      .set({ deletedAt: now, updatedAt: now, isActive: false })
      .where(eq(scheduleRules.id, ruleId)),
  );
  return ruleId;
});

export const createOverride = Effect.fn("schedule.createOverride")(function* (
  input: CreateScheduleOverrideInput,
) {
  yield* requireParishEditor("schedule.createOverride");
  const { db } = yield* ParvisDb;
  const now = new Date();
  const row: ScheduleOverride = {
    id: createID("scheduleOverride"),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    churchId: input.churchId ?? null,
    date: input.date,
    type: input.type,
    action: input.action,
    replacesRuleId: input.replacesRuleId ?? null,
    title: input.title ?? null,
    startTime: input.startTime ?? null,
    endTime: input.endTime ?? null,
    language: input.language ?? null,
    location: input.location ?? null,
    reason: input.reason,
  };
  yield* runDbExec("schedule.createOverride", () => db.insert(scheduleOverrides).values(row));
  return row;
});

export const softDeleteOverride = Effect.fn("schedule.softDeleteOverride")(function* (
  overrideId: string,
) {
  yield* requireParishEditor("schedule.softDeleteOverride");
  const { db } = yield* ParvisDb;
  const existing = yield* runDb("schedule.findOverride", () =>
    db
      .select()
      .from(scheduleOverrides)
      .where(and(eq(scheduleOverrides.id, overrideId), isNull(scheduleOverrides.deletedAt)))
      .limit(1),
  );
  if (existing[0] === undefined) {
    return yield* new EntityNotFoundError({ entity: "scheduleOverride", id: overrideId });
  }
  const now = new Date();
  yield* runDbExec("schedule.softDeleteOverride", () =>
    db
      .update(scheduleOverrides)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(scheduleOverrides.id, overrideId)),
  );
  return overrideId;
});
