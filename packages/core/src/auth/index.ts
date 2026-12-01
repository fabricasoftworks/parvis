import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins";
import type { ParvisDatabase } from "../drizzle/client.ts";
import { accounts, sessions, users, verifications } from "./auth.sql.ts";

export { accounts, sessions, users, verifications, type User } from "./auth.sql.ts";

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

/**
 * Create a Better Auth instance bound to a parish's SQLite database (D1 or Turso).
 * Supports passwordless email magic links plus optional email/password sign-in.
 */
export function createParvisAuth(options: CreateParvisAuthOptions) {
  const trustedOrigins = options.trustedOrigins;
  return betterAuth({
    appName: "Parvis CMS",
    baseURL: options.baseURL,
    secret: options.secret,
    ...(trustedOrigins !== undefined ? { trustedOrigins } : undefined),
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
