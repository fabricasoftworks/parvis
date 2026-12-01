import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import * as Effect from "effect/Effect";
import type { ActorInfo } from "../actor.ts";
import { ParvisDb, runDb, runDbExec } from "../drizzle/client.ts";
import type { ParvisDatabase } from "../drizzle/client.ts";
import { createID } from "../drizzle/id.ts";
import { EntityNotFoundError, ForbiddenError } from "../errors.ts";
import { accounts, sessions, users, verifications } from "./auth.sql.ts";

export { accounts, sessions, users, verifications } from "./auth.sql.ts";
export type { User } from "./auth.sql.ts";

export const userRoleValues = ["parish_admin", "parish_editor", "group_leader"] as const;
export type UserRole = (typeof userRoleValues)[number];

export interface MagicLinkPayload {
  readonly email: string;
  readonly token: string;
  readonly url: string;
}

export interface CreateParvisAuthOptions {
  readonly db: ParvisDatabase;
  readonly baseURL: string;
  readonly secret: string;
  readonly trustedOrigins?: Array<string> | undefined;
  readonly sendMagicLink?: ((payload: MagicLinkPayload) => Promise<void>) | undefined;
}

export interface AuthenticatedSessionUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
}

export interface ResolvedAuthSession {
  readonly user: AuthenticatedSessionUser | null;
  readonly actor: ActorInfo;
}

function parseUserRole(raw: unknown): UserRole {
  const matched = userRoleValues.find((role) => role === raw);
  return matched ?? "parish_editor";
}

/**
 * Create a Better Auth instance bound to a parish's SQLite database (D1 or Turso).
 * Supports passwordless email magic links plus optional email/password sign-in,
 * issuing Parvis `usr_`-prefixed Crockford base32 IDs for users.
 */
export function createParvisAuth(options: CreateParvisAuthOptions) {
  const trustedOrigins = options.trustedOrigins;
  return betterAuth({
    appName: "Parvis CMS",
    baseURL: options.baseURL,
    secret: options.secret,
    ...(trustedOrigins !== undefined ? { trustedOrigins } : undefined),
    advanced: {
      database: {
        generateId: ({ model }) => (model === "user" ? createID("user") : crypto.randomUUID()),
      },
    },
    database: drizzleAdapter(options.db, {
      provider: "sqlite",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
      },
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          defaultValue: "parish_editor",
          input: false,
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 60 * 15,
        sendMagicLink: async ({ email, token, url }) => {
          if (options.sendMagicLink !== undefined) {
            await options.sendMagicLink({ email, token, url });
            return;
          }
          console.info(`[Parvis Auth] Magic link for ${email}: ${url} (token: ${token})`);
        },
      }),
    ],
  });
}

export type ParvisAuth = ReturnType<typeof createParvisAuth>;

/**
 * Resolve the authenticated Better Auth session from request headers into a
 * typed Parvis `ActorInfo` for Effect domain authorization.
 */
export async function resolveActorFromSession(
  auth: ParvisAuth,
  headers: Headers,
): Promise<ResolvedAuthSession> {
  const session = await auth.api.getSession({ headers });
  if (session === null) {
    return {
      user: null,
      actor: { type: "public" },
    };
  }

  const role = parseUserRole(session.user.role);
  const user: AuthenticatedSessionUser = {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role,
  };

  if (role === "parish_admin") {
    return { user, actor: { type: "parish_admin", userId: user.id } };
  }
  if (role === "parish_editor") {
    return { user, actor: { type: "parish_editor", userId: user.id } };
  }
  return { user, actor: { type: "group_leader", userId: user.id, groupIds: [] } };
}

/**
 * Returns true if at least one parish staff account exists in this parish database.
 * When false, the Admin app routes to the first-run parish setup flow.
 */
export const hasAnyUsers = Effect.gen(function* () {
  const { db } = yield* ParvisDb;
  const rows = yield* runDb("auth.hasAnyUsers", () => db.select().from(users).limit(1));
  return rows.length > 0;
});

/**
 * Promote a newly created user to `parish_admin` ONLY when no `parish_admin` exists yet.
 * Refuses with `ForbiddenError` once an administrator has been configured.
 */
export const promoteInitialAdmin = Effect.fn("auth.promoteInitialAdmin")(function* (
  userId: string,
) {
  const { db } = yield* ParvisDb;
  const existingAdmins = yield* runDb("auth.findExistingAdmins", () =>
    db.select().from(users).where(eq(users.role, "parish_admin")).limit(1),
  );
  if (existingAdmins.length > 0) {
    return yield* new ForbiddenError({
      action: "auth.promoteInitialAdmin",
      reason: "A parish administrator already exists for this parish.",
    });
  }

  const targetRows = yield* runDb("auth.findUser", () =>
    db.select().from(users).where(eq(users.id, userId)).limit(1),
  );
  if (targetRows[0] === undefined) {
    return yield* new EntityNotFoundError({ entity: "user", id: userId });
  }

  yield* runDbExec("auth.promoteInitialAdmin", () =>
    db
      .update(users)
      .set({ role: "parish_admin", emailVerified: true, updatedAt: new Date() })
      .where(eq(users.id, userId)),
  );
  return userId;
});
