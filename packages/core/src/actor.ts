import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { ForbiddenError, UnauthorizedError } from "./errors.ts";

/**
 * Discriminated union modeling who is performing an operation in Parvis.
 * Domain services `yield* Actor` and enforce permissions right next to data mutations.
 */
export type ActorInfo =
  | { readonly type: "public" }
  | { readonly type: "system"; readonly reason: string }
  | { readonly type: "parish_admin"; readonly userId: string }
  | { readonly type: "parish_editor"; readonly userId: string }
  | {
      readonly type: "group_leader";
      readonly userId: string;
      readonly groupIds: ReadonlyArray<string>;
    };

export class Actor extends Context.Service<Actor, ActorInfo>()("@parvis/core/actor") {
  static layer = (actor: ActorInfo): Layer.Layer<Actor> => Layer.succeed(Actor, actor);

  static publicLayer: Layer.Layer<Actor> = Layer.succeed(Actor, { type: "public" });

  static systemLayer = (reason: string): Layer.Layer<Actor> =>
    Layer.succeed(Actor, { type: "system", reason });
}

/**
 * Require a parish-wide administrator or system actor.
 */
export const requireParishAdmin = Effect.fn("Actor.requireParishAdmin")(function* (action: string) {
  const actor = yield* Actor;
  if (actor.type === "parish_admin" || actor.type === "system") {
    return actor;
  }
  if (actor.type === "public") {
    return yield* new UnauthorizedError({
      message: `Sign in as a parish administrator to perform "${action}".`,
    });
  }
  return yield* new ForbiddenError({
    action,
    reason: "Requires parish_admin role.",
  });
});

/**
 * Require parish-wide editing permissions (`parish_admin`, `parish_editor`, or `system`).
 */
export const requireParishEditor = Effect.fn("Actor.requireParishEditor")(function* (
  action: string,
) {
  const actor = yield* Actor;
  if (actor.type === "parish_admin" || actor.type === "parish_editor" || actor.type === "system") {
    return actor;
  }
  if (actor.type === "public") {
    return yield* new UnauthorizedError({
      message: `Sign in to perform "${action}".`,
    });
  }
  return yield* new ForbiddenError({
    action,
    reason: "Requires parish_editor or parish_admin role.",
  });
});

/**
 * Require permission to manage a specific ministry/group (either parish editor+ or leader of that group).
 */
export const requireGroupAccess = Effect.fn("Actor.requireGroupAccess")(function* (
  groupId: string,
  action: string,
) {
  const actor = yield* Actor;
  if (actor.type === "parish_admin" || actor.type === "parish_editor" || actor.type === "system") {
    return actor;
  }
  if (actor.type === "group_leader") {
    if (actor.groupIds.includes(groupId)) {
      return actor;
    }
    return yield* new ForbiddenError({
      action,
      reason: `Not assigned as a leader for group "${groupId}".`,
    });
  }
  return yield* new UnauthorizedError({
    message: `Sign in to perform "${action}".`,
  });
});
