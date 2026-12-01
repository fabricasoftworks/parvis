import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins";
import type { ParvisDatabase } from "../db/client.ts";
import { schema } from "../db/schema.ts";

export interface MagicLinkPayload {
  readonly email: string;
  readonly token: string;
  readonly url: string;
}

export interface CreateParvisAuthOptions {
  readonly db: ParvisDatabase;
  readonly baseURL: string;
  readonly secret: string;
  readonly trustedOrigins?: string[] | undefined;
  /**
   * Custom transactional email transport (e.g. Resend, Postmark, Cloudflare Email).
   * Defaults to logging the magic link URL to the server console for local dev.
   */
  readonly sendMagicLink?: ((payload: MagicLinkPayload) => Promise<void>) | undefined;
}

/**
 * Create a Better Auth instance bound to a parish's SQLite database (D1 or Turso).
 * Supports passwordless email magic links (recommended for parish staff) plus
 * optional email/password sign-in.
 */
export function createParvisAuth(options: CreateParvisAuthOptions) {
  return betterAuth({
    appName: "Parvis CMS",
    baseURL: options.baseURL,
    secret: options.secret,
    ...(options.trustedOrigins !== undefined ? { trustedOrigins: options.trustedOrigins } : {}),
    database: drizzleAdapter(options.db, {
      provider: "sqlite",
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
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
        expiresIn: 60 * 15, // 15 minutes
        sendMagicLink: async ({ email, token, url }) => {
          if (options.sendMagicLink !== undefined) {
            await options.sendMagicLink({ email, token, url });
            return;
          }
          // Safe local development fallback
          console.info(`[Parvis Auth] Magic link for ${email}: ${url} (token: ${token})`);
        },
      }),
    ],
  });
}

export type ParvisAuth = ReturnType<typeof createParvisAuth>;
